// scripts/build-corpus.mjs - Rebuild app/corpus from neon1's public sources only.
// Usage: node scripts/build-corpus.mjs     (GITHUB_TOKEN, if set, is used for GitHub API lookups)
//        node scripts/build-corpus.mjs --bundle <chat.bundle.json> --label <commit>
//
// --bundle reads the neon1-corpus chat bundle from a file instead of the latest release, so a
// corpus branch can be tried here before it is released (export it with `node tools/export.mjs
// --target chat` in neon1-corpus). --label is the full commit the bundle was exported from: check-corpus.mjs
// fetches it by that name, and a branch name moves on. Everything else is fetched and checked as
// usual, and a bundle with the same documents builds the same digest as the release that carries them.
//
// Every source is already public: the latest release of neon1-corpus, where neon1's public words
// are written once (the site's copy, services, case studies, policies, and 1NEON help), and the
// READMEs of public repositories, listed once in SOURCES below. The corpus holds only that public
// text; visitors' own messages are a separate, untrusted input the prompt treats as questions.
//
// The build is all or nothing. Every source is fetched and checked first (HTTP status, required
// content, size bounds, each corpus document's digest); only then is the new corpus written beside
// the old one and swapped in, with a manifest recording each source's URL, revision, fetch time, and
// digest. A failed required source leaves the last complete corpus untouched. Files for sources
// that are gone (a document dropped from the corpus, or a source removed from the list) disappear
// with the swap.

import { readFileSync } from "node:fs";
import { mkdir, rename, rm, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { corpusDigest, readCorpus } from "../app/src/corpus.mjs";

const OUT = new URL("../app/corpus/", import.meta.url);
const OWNER = "neon1llc";
const AGENT = { "user-agent": "neon1-chat corpus builder" };

// ---- The source manifest: the only places the corpus may come from ----
//
// kind: "corpus" is every document in neon1-corpus's chat bundle, from its latest release, one file
// each; "readme" is Markdown cut to `max` at a clean break. min and max are characters of body text
// (per document for the corpus); must lists text a good fetch always contains (all documents together
// for the corpus).
const README = (repo, title) => ({
  file: `repo-${repo.toLowerCase()}.md`,
  kind: "readme",
  repo,
  path: "README.md",
  heading: `${title}: the repository README, written for developers`,
  url: `https://github.com/${OWNER}/${repo}`,
  required: true,
  min: 200,
  max: 5000,
  must: [/\w/],
});

export const SOURCES = [
  // neon1-corpus is the main source; everything the assistant says should trace back to it
  { file: "corpus-", kind: "corpus", repo: "neon1-corpus", asset: "chat.bundle.json", url: `https://github.com/${OWNER}/neon1-corpus`, required: true, min: 100, max: 40000, must: [/neon1/, /1NEON/, /Needs, Execute, Observe/] },
  // Repository READMEs describe the open source work in the owner's own words
  README("neon1-site", "The neon1.tech website"),
  README("neon1-1NEON", "1NEON, the client portal"),
  README("neon1-aws-core", "Terraform for neon1.tech on AWS"),
  README("aws-clip", "AWS CLIP (AWS CLI Plus)"),
];

// A corpus document links to its live page when it has one, and to the site otherwise
const HOME = "https://neon1.tech/";

// A corpus document's own page, as neon1-site names it (scripts/knowledge-lib.mjs slugOf): the id less its
// shelf's prefix, so "policy-security" on the policies shelf is /knowledge/policies/security/ and a blog
// post is /blog/<name>/. Neo links it
const PREFIXES = {
  policies: ["policies-", "policy-"],
  products: ["products-", "product-"],
  "case-studies": ["case-studies-", "case-"],
  engagement: ["engagement-", "company-", "policy-"],
};
function pageOf({ id = "", section = "" } = {}) {
  if (!/^[a-z0-9-]+$/.test(id) || !/^[a-z0-9-]+$/.test(section)) return null;
  const prefix = (PREFIXES[section] ?? [`${section}-`]).find((p) => id.startsWith(p) && id.length > p.length);
  const slug = prefix ? id.slice(prefix.length) : id;
  return section === "blog" ? `${HOME}blog/${slug}/` : `${HOME}knowledge/${section}/${slug}/`;
}

/**
 * A corpus document with its links to other documents made whole. The documents link each other by file
 * ("../engagement/pricing.md"), which Neo copies into replies where it leads nowhere. Each such link becomes the
 * address of that document's page, with any "#section" kept. `pages` gives each document's address by its corpus
 * path (pageAddresses). A link to a document with no page keeps its words and loses the link.
 */
export function wholeLinks(text, source = "", pages = {}) {
  const folder = source.split("/").slice(0, -1);
  return text.replace(/\[([^\]\n]+)\]\(((?:\.\.?\/)*(?:[a-z0-9-]+\/)*[a-z0-9-]+\.md)(#[\w-]+)?\)/g, (_, label, target, part = "") => {
    const path = [...folder];
    for (const step of target.split("/")) {
      if (step === "..") path.pop();
      else if (step !== ".") path.push(step);
    }
    const url = pages[path.join("/")];
    return url ? `[${label}](${url}${part})` : label;
  });
}

/**
 * Each document's address by its corpus path. A document Neo carries has the address its title line names:
 * where it is published, or its page on the site (which the site keeps even for a document that moved). The
 * bundle's `pages` list adds the documents with a page that Neo doesn't carry, such as the templates.
 */
export function pageAddresses(bundle) {
  const carried = bundle.files.filter((d) => d.source && d.type !== "directive");
  const urls = (docs) => Object.fromEntries(docs.map(([source, doc]) => [source, doc.published ?? pageOf(doc)]).filter(([, url]) => url));
  return { ...urls(Object.entries(bundle.pages ?? {})), ...urls(carried.map((d) => [d.source, d])) };
}

// All sources together, so the prompt (and its cost per question) stays bounded. Raised from 100,000
// for corpus v0.23.0 (operational FAQ answers and fuller policies, about 110,000), then from 120,000
// for corpus v0.35.1 (about 126,000, with the 1NEON help grown), then from 140,000 for the
// commercial-positioning corpus, which adds where-else-to-get-help, the capability statement, and four
// service pages (about 160,000, some 40,000 tokens); cached, so cost moves little. Doubled to 340,000
// (December 2026) so Neo reads every guide in full and links it: about 1.1 cents a question at most at Qwen3
// Next's price. A blog post counts only as its card (postCard), so new posts barely move the total
const TOTAL_MAX = 340000;

// ---- Blog posts as cards ----

/**
 * What Neo reads of a blog post: its title, date, one-line summary, Summary box, and link, never its body.
 * The date shows when the bundle gives one. A post with no Summary box fails the build, so a body can't slip in.
 */
export function postCard(doc) {
  const text = doc.text.trim();
  const box = /^(# .+\n\n(?:[^\n]+\n\n)?\*\*Summary\*\*\n\n(?:- .+(?:\n|$))+)/.exec(text);
  if (!box) throw new Error(`${doc.file}: a blog post with no Summary box under its title`);
  const url = pageOf(doc) ?? HOME;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(doc.created ?? "")
    ? `, ${new Date(`${doc.created}T00:00:00Z`).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })}`
    : "";
  const [title, ...rest] = box[1].trimEnd().split("\n");
  // A link to one of the post's own sections has to name the post, since the section isn't here
  const summary = rest.join("\n").replaceAll("](#", `](${url}#`);
  return `${title}\n\n*Blog post${date}. Only its summary is here; the full post is at ${url}*${summary ? `\n${summary}` : ""}`;
}

// ---- Cutting long READMEs ----

/**
 * Cut long Markdown to at most `max` characters. The last section break ("\n## ") is the best
 * place; failing that (no heading, or only one so early that most of the text would go), the
 * last paragraph break; failing that, the last line or space. The result never exceeds `max`.
 */
export function cut(text, max) {
  if (text.length <= max) return text;
  const head = text.slice(0, max + 1);
  for (const mark of ["\n## ", "\n\n", "\n", " "]) {
    const at = head.lastIndexOf(mark);
    if (at >= max / 2) return text.slice(0, at).trimEnd();
  }
  return text.slice(0, max).trimEnd();
}

// ---- Fetching, with provenance ----

const sha256 = (text) => createHash("sha256").update(text).digest("hex");

/**
 * Fetch every source and build the new corpus in memory, or throw if any required source fails.
 * Returns { files, manifest }. `fetch` and `now` are injectable so tests never touch the network.
 */
export async function build({ fetch = globalThis.fetch, now = new Date(), log = console.log, token = process.env.GITHUB_TOKEN, bundle: local = null } = {}) {
  // Each request is bounded; a hung source fails the build instead of hanging the job
  const get = async (url, headers = {}) => {
    const res = await fetch(url, { headers: { ...AGENT, ...headers }, signal: AbortSignal.timeout(20000) });
    return { ok: res.ok, status: res.status, text: res.ok ? await res.text() : "" };
  };
  const api = (path, accept) => get(`https://api.github.com/repos/${OWNER}/${path}`, { accept, ...(token ? { authorization: `Bearer ${token}` } : {}) });

  // Each repository's main is pinned to one commit first, so every file from it is consistent
  // and the manifest says exactly which revision was read
  const commits = new Map();
  const commit = async (repo) => {
    if (!commits.has(repo)) {
      const res = await api(`${repo}/commits/main`, "application/vnd.github.sha");
      const sha = res.text.trim();
      if (!res.ok || !/^[0-9a-f]{40}$/.test(sha)) throw new Error(`${repo}: can't resolve main (HTTP ${res.status})`);
      commits.set(repo, sha);
    }
    return commits.get(repo);
  };

  const files = [];
  const sources = [];
  const fetched = now.toISOString();
  // Records each document with its source, revision, and digest for the manifest
  const add = (file, url, from, revision, text) => {
    files.push({ name: file, text });
    sources.push({ file, url, source: from, revision, fetched, sha256: sha256(text), chars: text.length });
    log(`${file}: ${text.length} chars`);
  };

  for (const src of SOURCES) {
    if (src.kind === "corpus") {
      await corpus(src);
      continue;
    }
    const revision = await commit(src.repo);
    const from = `https://raw.githubusercontent.com/${OWNER}/${src.repo}/${revision}/${src.path}`;
    const res = await get(from);
    if (!res.ok) {
      if (src.required) throw new Error(`${src.file}: HTTP ${res.status} from ${from}`);
      log(`${src.file}: HTTP ${res.status}, optional, left out`);
      continue;
    }
    const body = cut(res.text.trim(), src.max);
    if (body.length < src.min) throw new Error(`${src.file}: ${body.length} characters, expected at least ${src.min}`);
    const missing = src.must.find((re) => !re.test(body));
    if (missing) throw new Error(`${src.file}: missing expected content ${missing}`);
    add(src.file, src.url, from, revision, `# ${src.heading} (${src.url})\n\n${body}\n`);
  }

  // The latest neon1-corpus release, one file per document in the bundle's order. Each document's
  // text must match the digest the bundle gives it, and the set as a whole must hold the must list
  async function corpus(src) {
    let tag, from, text;
    if (local) {
      // A bundle from a file: the label stands in for the release tag
      tag = local.label;
      from = `${src.url}#${local.label}`;
      text = local.text;
    } else {
      const release = await api(`${src.repo}/releases/latest`, "application/vnd.github+json");
      tag = release.ok ? JSON.parse(release.text).tag_name : "";
      if (!/^v\d+\.\d+\.\d+$/.test(tag ?? "")) throw new Error(`${src.repo}: can't resolve the latest release (HTTP ${release.status})`);
      from = `https://github.com/${OWNER}/${src.repo}/releases/download/${tag}/${src.asset}`;
      const res = await get(from);
      if (!res.ok) throw new Error(`${src.repo}: HTTP ${res.status} from ${from}`);
      text = res.text;
    }
    const bundle = JSON.parse(text);
    if (!Array.isArray(bundle.files) || !bundle.files.length) throw new Error(`${src.repo} ${tag}: the bundle lists no documents`);

    const pages = pageAddresses(bundle);

    for (const doc of bundle.files) {
      const label = `${src.repo} ${tag} ${doc.file}`;
      if (!/^[a-z0-9-]+\.md$/.test(doc.file ?? "") || typeof doc.text !== "string") throw new Error(`${label}: not a corpus document`);
      if (sha256(doc.text) !== doc.sha256) throw new Error(`${label}: text doesn't match its digest`);
      const body = wholeLinks(doc.type === "post" ? postCard(doc) : doc.text.trim(), doc.source, pages);
      if (body.length < src.min) throw new Error(`${label}: ${body.length} characters, expected at least ${src.min}`);
      if (body.length > src.max) throw new Error(`${label}: ${body.length} characters, over its bound of ${src.max}`);
      // The document's own title line names its live page, so the assistant can link to it
      const url = doc.published ?? (doc.type === "directive" ? null : pageOf(doc)) ?? HOME;
      // A directive (Neo's character and rules) is kept apart from the facts by its file name, and has
      // no page of its own, so its title names none
      const directive = doc.type === "directive";
      const text = directive ? `${body}\n` : `${body.replace(/^# (.+)/, `# $1 (${url})`)}\n`;
      const file = directive ? `directive-${doc.file}` : `${src.file}${doc.file}`;
      add(file, url, `${from}#${doc.file}`, `${src.repo} ${tag}`, text);
    }
    const all = bundle.files.map((d) => d.text).join("\n");
    const missing = src.must.find((re) => !re.test(all));
    if (missing) throw new Error(`${src.repo} ${tag}: missing expected content ${missing}`);
  }

  const chars = files.reduce((n, f) => n + f.text.length, 0);
  if (chars > TOTAL_MAX) throw new Error(`corpus: ${chars} characters, over the total bound of ${TOTAL_MAX}`);
  return { files, manifest: { digest: corpusDigest(files), chars, sources } };
}

/**
 * Swap a complete corpus into place: write it to a fresh sibling folder, then rename the old
 * folder away and the new one in. Unchanged text (same digest and files) writes nothing, so a
 * routine refresh with nothing new leaves the tree clean. Returns whether anything changed.
 */
export async function publish({ files, manifest }, out = OUT) {
  try {
    const current = readCorpus(out);
    const same = current.digest === manifest.digest && current.files.length === files.length;
    if (same) return false;
  } catch {
    // No readable corpus yet: publish
  }

  const dir = new URL("..", out);
  const name = out.pathname.split("/").filter(Boolean).pop();
  const next = new URL(`.${name}-next/`, dir);
  const old = new URL(`.${name}-old/`, dir);
  await rm(next, { recursive: true, force: true });
  await rm(old, { recursive: true, force: true });
  await mkdir(next, { recursive: true });
  for (const f of files) await writeFile(new URL(f.name, next), f.text);
  await writeFile(new URL("manifest.json", next), `${JSON.stringify(manifest, null, 2)}\n`);

  // The only moment the corpus folder changes: two renames, with the old one restored on failure
  let moved = false;
  try {
    await rename(out, old);
    moved = true;
  } catch (err) {
    if (err.code !== "ENOENT") throw err;
  }
  try {
    await rename(next, out);
  } catch (err) {
    if (moved) await rename(old, out);
    throw err;
  }
  await rm(old, { recursive: true, force: true });
  return true;
}

// Run as a script: build, then publish only a complete, valid corpus
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const args = process.argv.slice(2);
  let file = null;
  let label = "local bundle";
  let invalid = false;
  for (let i = 0; i < args.length; i++) {
    if ((args[i] === "--bundle" || args[i] === "--label") && args[i + 1] && !args[i + 1].startsWith("--")) {
      if (args[i] === "--bundle") file = args[++i];
      else label = args[++i];
    } else {
      invalid = true;
      break;
    }
  }
  if (invalid || (!file && args.includes("--label"))) {
    console.error("Usage: node scripts/build-corpus.mjs [--bundle <chat.bundle.json> --label <commit>]");
    process.exit(2);
  }
  const bundle = file ? { label, text: readFileSync(file, "utf8") } : null;
  const built = await build({ bundle });
  const changed = await publish(built);
  console.log(changed ? `corpus updated: ${built.manifest.digest}` : `corpus unchanged: ${built.manifest.digest}`);
}
