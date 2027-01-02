// app/test/corpus.test.mjs - The corpus builder and loader, with every fetch faked: bounds that
// hold without a heading, failed or empty sources that leave the last corpus intact, retired
// files that disappear, documents checked against their digests, provenance, the order the prompt
// reads them in, and change detection that sees new and deleted files as well as edits. No
// network, AWS, or live site is touched.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm } from "node:fs/promises";
import { readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { SOURCES, build, publish, cut } from "../../scripts/build-corpus.mjs";
import { loadCorpus, readCorpus, corpusDigest } from "../src/corpus.mjs";

const SHA = "a".repeat(40);
const TAG = "v9.9.9";
const sha256 = (text) => createHash("sha256").update(text).digest("hex");

// A synthetic neon1-corpus chat bundle: each document carries its own digest, as the real export does
const DOCS = [
  ["company-about.md", `# About\n\nSynthetic public text about neon1. ${"About words. ".repeat(20)}`],
  ["case-synthetic.md", `# A synthetic case\n\nNeeds, Execute, Observe, and Normalize. ${"Case words. ".repeat(20)}`, ],
  ["policy-privacy.md", `# Privacy policy\n\nneon1 LLC runs 1NEON and keeps this synthetic text public. ${"Synthetic clause. ".repeat(20)}`, "https://neon1.tech/1NEON/privacy"],
];
const bundle = (docs = DOCS, tamper = (d) => d) =>
  JSON.stringify({ files: docs.map(([file, text, published], order) => tamper({ file, order, sha256: sha256(text), text, ...(published ? { published } : {}) })) });

// A fake public internet: `over` replaces the answer for any URL containing its key
function internet(over = {}) {
  const seen = [];
  const fetch = async (input) => {
    const url = String(input);
    seen.push(url);
    for (const [key, answer] of Object.entries(over)) if (url.includes(key)) return answer();
    if (url === "https://api.github.com/repos/neon1llc/neon1-corpus/releases/latest") return new Response(JSON.stringify({ tag_name: TAG }));
    if (url.startsWith("https://api.github.com/repos/neon1llc/") && url.endsWith("/commits/main")) return new Response(SHA);
    if (url === `https://github.com/neon1llc/neon1-corpus/releases/download/${TAG}/chat.bundle.json`) return new Response(bundle());
    if (url.startsWith(`https://raw.githubusercontent.com/neon1llc/`) && url.endsWith(`/${SHA}/README.md`)) {
      return new Response(`# Synthetic README\n\n${"Readme words. ".repeat(40)}`);
    }
    throw new Error(`unexpected request blocked: ${url}`);
  };
  return { fetch, seen };
}
const quiet = () => {};
const answer = (body, status = 200) => () => new Response(body, { status });

// A corpus folder holding a previous good build, plus stray files from the past
async function previous() {
  const root = await mkdtemp(join(tmpdir(), "corpus-test-"));
  const out = pathToFileURL(join(root, "corpus") + "/");
  const old = await build({ fetch: internet().fetch, log: quiet });
  await publish(old, out);
  return { root, out, old };
}

// ---- Bounds ----

test("a README with no section break is still cut to its bound", () => {
  const out = cut("A".repeat(6200), 5000);
  assert.ok(out.length <= 5000);
  assert.equal(out.length, 5000);
});

test("an early heading alone doesn't cut a README down to a stub", () => {
  const text = `# T\n\n## First\n\n${"word ".repeat(1300)}`;
  const out = cut(text, 5000);
  assert.ok(out.length <= 5000 && out.length > 2500, String(out.length));
});

test("a README with headings is cut at the last section break before the bound", () => {
  const text = `# T\n\n${"a ".repeat(1500)}\n## Later\n\n${"b ".repeat(2000)}`;
  const out = cut(text, 5000);
  assert.ok(out.length <= 5000);
  assert.ok(!out.includes("## Later"));
});

test("generated README bodies never exceed their bound, through the whole build", async () => {
  const { fetch } = internet({ "README.md": answer("A".repeat(6200)) });
  const { files } = await build({ fetch, log: quiet });
  for (const f of files.filter((f) => f.name.startsWith("repo-"))) {
    const body = f.text.split("\n\n").slice(1).join("\n\n").trim();
    assert.ok(body.length <= 5000, `${f.name}: ${body.length}`);
  }
});

test("one document over its own bound, or all over the total, fails the build", async () => {
  const huge = [["company-about.md", `# About\n\nneon1 1NEON Needs, Execute, Observe ${"x".repeat(40500)}`]];
  await assert.rejects(build({ fetch: internet({ "chat.bundle.json": answer(bundle(huge)) }).fetch, log: quiet }), /company-about\.md: \d+ characters, over its bound of 40000/);
  // Each document within its own bound, but together past the total
  const many = Array.from({ length: 14 }, (_, i) => i + 1).map((n) => [`page-${n}.md`, `# Page ${n}\n\nneon1 1NEON Needs, Execute, Observe ${"p".repeat(26000)}`]);
  await assert.rejects(build({ fetch: internet({ "chat.bundle.json": answer(bundle(many)) }).fetch, log: quiet }), /over the total bound of 340000/);
});

// ---- Blog posts as cards ----

const POST = "# A synthetic post\n\nWhat the post is about, in one line.\n\n**Summary**\n\n- The first point.\n- [The steps](#the-steps) come last.\n\nBODY opening paragraph.\n\n## The steps\n\n- BODY step.\n";
const posts = (text, extra = {}) => {
  const data = JSON.parse(bundle([...DOCS, ["blog-a-post.md", text]]));
  Object.assign(data.files.at(-1), { id: "blog-a-post", section: "blog", type: "post", created: "2026-12-18", ...extra });
  return JSON.stringify(data);
};

test("a blog post enters the corpus as its title, date, summary, and link, never its body", async () => {
  const { files, manifest } = await build({ fetch: internet({ "chat.bundle.json": answer(posts(POST)) }).fetch, log: quiet });
  const card = files.find((f) => f.name === "corpus-blog-a-post.md").text;
  const url = "https://neon1.tech/blog/a-post/";
  assert.equal(card, `# A synthetic post (${url})\n\n*Blog post, December 18, 2026. Only its summary is here; the full post is at ${url}*\n\nWhat the post is about, in one line.\n\n**Summary**\n\n- The first point.\n- [The steps](${url}#the-steps) come last.\n`);
  assert.ok(files.every((f) => !f.text.includes("BODY")), "no file holds the body");
  assert.equal(manifest.sources.find((s) => s.file === "corpus-blog-a-post.md").chars, card.length);
});

test("a blog post with no date still makes a card, and one with no Summary box fails the build", async () => {
  const run = (text, extra) => build({ fetch: internet({ "chat.bundle.json": answer(posts(text, extra)) }).fetch, log: quiet });
  const { files } = await run(POST, { created: undefined });
  assert.match(files.find((f) => f.name === "corpus-blog-a-post.md").text, /\*Blog post\. Only its summary/);
  await assert.rejects(run(`# A synthetic post\n\nBODY ${"words ".repeat(40)}`), /blog-a-post\.md: a blog post with no Summary box/);
});

test("the stored corpus holds each blog post as a card of a few lines", () => {
  const { files } = readCorpus(new URL("../corpus/", import.meta.url));
  const stored = files.filter((f) => (f.name ?? f).startsWith("corpus-blog-"));
  assert.ok(stored.length, "there are posts to check");
  for (const f of stored) {
    const text = readFileSync(new URL(`../corpus/${f.name ?? f}`, import.meta.url), "utf8");
    assert.match(text, /^# .+\n\n\*Blog post/, f.name ?? f);
    assert.ok(/\n- [^\n]+\n$/.test(text), `${f.name ?? f} ends with its Summary box`);
    assert.ok(text.length < 1500, `${f.name ?? f}: ${text.length}`);
  }
});

// ---- A bundle from a file, before its release ----

test("a bundle read from a file builds the same text and digest as the release that carries it", async () => {
  const release = await build({ fetch: internet().fetch, log: quiet });
  const files = internet();
  // Only the releases lookup and the bundle download are replaced; the READMEs are fetched as usual
  const local = await build({ fetch: files.fetch, log: quiet, bundle: { label: "branch docs/example", text: bundle() } });
  assert.equal(local.manifest.digest, release.manifest.digest);
  assert.ok(!files.seen.some((u) => u.includes("/releases/")), "no release is looked up");
  const src = local.manifest.sources.find((s) => s.file === "corpus-company-about.md");
  assert.match(src.revision, /neon1-corpus branch docs\/example/);
  assert.match(src.source, /#branch docs\/example#company-about\.md$/);
});

test("a local bundle is checked like a release: digests and the must list still apply", async () => {
  const tampered = bundle(DOCS, (d) => (d.file === "company-about.md" ? { ...d, text: `${d.text} changed` } : d));
  await assert.rejects(build({ fetch: internet().fetch, log: quiet, bundle: { label: "x", text: tampered } }), /text doesn't match its digest/);
  const plain = [["company-about.md", `# About\n\n${"No marker words. ".repeat(20)}`]];
  await assert.rejects(build({ fetch: internet().fetch, log: quiet, bundle: { label: "x", text: bundle(plain) } }), /missing expected content/);
});

// ---- Failed, empty, and retired sources ----

test("a bundle with no documents, or without the expected content, fails the build and the last corpus stays", async () => {
  const { out, old } = await previous();
  await assert.rejects(build({ fetch: internet({ "chat.bundle.json": answer(bundle([])) }).fetch, log: quiet }), /lists no documents/);
  const plain = [["company-about.md", `# About\n\n${"Words with no names in them. ".repeat(10)}`]];
  await assert.rejects(build({ fetch: internet({ "chat.bundle.json": answer(bundle(plain)) }).fetch, log: quiet }), /missing expected content/);
  assert.equal(readCorpus(out).digest, old.manifest.digest);
});

test("a required source's HTTP error, a missing release, or an unresolvable commit fails the build", async () => {
  await assert.rejects(build({ fetch: internet({ "chat.bundle.json": answer("gone", 404) }).fetch, log: quiet }), /HTTP 404/);
  await assert.rejects(build({ fetch: internet({ "releases/latest": answer("not found", 404) }).fetch, log: quiet }), /can't resolve the latest release/);
  await assert.rejects(build({ fetch: internet({ "README.md": answer("gone", 404) }).fetch, log: quiet }), /HTTP 404/);
  await assert.rejects(build({ fetch: internet({ "commits/main": answer("rate limited", 403) }).fetch, log: quiet }), /can't resolve main/);
});

test("a document whose text doesn't match its digest, or that isn't a Markdown file, fails the build", async () => {
  const forged = bundle(DOCS, (d) => (d.file === "policy-privacy.md" ? { ...d, text: d.text + " Changed after export." } : d));
  await assert.rejects(build({ fetch: internet({ "chat.bundle.json": answer(forged) }).fetch, log: quiet }), /doesn't match its digest/);
  const odd = bundle(DOCS, (d) => (d.file === "company-about.md" ? { ...d, file: "../about.md" } : d));
  await assert.rejects(build({ fetch: internet({ "chat.bundle.json": answer(odd) }).fetch, log: quiet }), /not a corpus document/);
});

test("a document dropped from the corpus, and a source no longer listed, leave the corpus", async () => {
  const { root, out } = await previous();
  await writeFile(join(root, "corpus", "repo-retired.md"), "RETIRED_SOURCE_SYNTHETIC_MARKER");
  assert.ok(!loadCorpus(out).includes("RETIRED_SOURCE_SYNTHETIC_MARKER"), "an unlisted file is never loaded");

  const fewer = internet({ "chat.bundle.json": answer(bundle(DOCS.slice(0, 2).map(([f, t]) => [f, `${t} 1NEON`]))) });
  const next = await build({ fetch: fewer.fetch, log: quiet });
  assert.equal(await publish(next, out), true);
  const names = await readdir(join(root, "corpus"));
  assert.ok(!names.includes("corpus-policy-privacy.md"));
  assert.ok(!names.includes("repo-retired.md"));
  assert.ok(!(await readdir(root)).some((n) => n.startsWith(".corpus")), "no staging folders left");
});

test("a rebuild with identical text writes nothing", async () => {
  const { root, out } = await previous();
  const before = await readFile(join(root, "corpus", "manifest.json"), "utf8");
  const again = await build({ fetch: internet().fetch, log: quiet, now: new Date("2030-01-01T00:00:00Z") });
  assert.equal(await publish(again, out), false);
  assert.equal(await readFile(join(root, "corpus", "manifest.json"), "utf8"), before);
});

test("a missing listed corpus file fails instead of being replaced", async () => {
  const { root, out, old } = await previous();
  const missing = old.files[0].name;
  await rm(join(root, "corpus", missing));
  const next = await build({ fetch: internet().fetch, log: quiet });
  await assert.rejects(publish(next, out), /ENOENT/);
  await assert.rejects(readFile(join(root, "corpus", missing)), /ENOENT/);
});

// ---- What the prompt reads ----

test("each document's title names its live page, or the site when it has none", async () => {
  const { files } = await build({ fetch: internet().fetch, log: quiet });
  const text = (name) => files.find((f) => f.name === name).text;
  assert.match(text("corpus-policy-privacy.md"), /^# Privacy policy \(https:\/\/neon1\.tech\/1NEON\/privacy\)\n/);
  assert.match(text("corpus-company-about.md"), /^# About \(https:\/\/neon1\.tech\/\)\n/);
});

test("the corpus documents lead in the bundle's order, then the READMEs", async () => {
  const { out } = await previous();
  const prompt = loadCorpus(out);
  const at = (s) => prompt.indexOf(s);
  assert.ok(at("# About") < at("# A synthetic case") && at("# A synthetic case") < at("# Privacy policy"));
  assert.ok(at("# Privacy policy") < at("# The neon1.tech website"));
});

// ---- Provenance ----

test("the manifest records each source's URL, revision, fetch time, and digest", async () => {
  const net = internet();
  const { manifest, files } = await build({ fetch: net.fetch, log: quiet, now: new Date("2026-11-09T12:00:00Z") });
  assert.equal(manifest.digest, corpusDigest(files));
  const policy = manifest.sources.find((s) => s.file === "corpus-policy-privacy.md");
  assert.equal(policy.revision, `neon1-corpus ${TAG}`);
  assert.equal(policy.url, "https://neon1.tech/1NEON/privacy");
  assert.equal(policy.source, `https://github.com/neon1llc/neon1-corpus/releases/download/${TAG}/chat.bundle.json#policy-privacy.md`);
  const readme = manifest.sources.find((s) => s.file === "repo-neon1-site.md");
  assert.equal(readme.revision, SHA);
  assert.equal(readme.source, `https://raw.githubusercontent.com/neon1llc/neon1-site/${SHA}/README.md`);
  assert.ok(manifest.sources.every((s) => s.fetched === "2026-11-09T12:00:00.000Z" && /^[0-9a-f]{64}$/.test(s.sha256)));
  // Every request went to a listed public source
  assert.ok(net.seen.every((u) => /^https:\/\/(api\.github\.com\/repos\/neon1llc\/|raw\.githubusercontent\.com\/neon1llc\/|github\.com\/neon1llc\/neon1-corpus\/releases\/download\/)/.test(u)));
});

test("the committed corpus matches its manifest, with nothing unlisted beside it", () => {
  const { manifest, digest, files } = readCorpus();
  assert.equal(digest, manifest.digest, "regenerate app/corpus/manifest.json after editing the corpus");
  const listed = new Set(files.map((f) => f.name));
  const onDisk = readdirSync(new URL("../corpus/", import.meta.url)).filter((n) => n !== "manifest.json");
  assert.deepEqual(onDisk.filter((n) => !listed.has(n)), []);
  const known = (name) => name.startsWith("directive-") || SOURCES.some((s) => (s.kind === "corpus" ? name.startsWith(s.file) : name === s.file));
  assert.deepEqual([...listed].filter((n) => !known(n)), []);
});

// ---- Change detection in refresh.yml ----

test("the refresh workflow sees an untracked-only addition and a deletion", async () => {
  const workflow = readFileSync(new URL("../../.github/workflows/refresh.yml", import.meta.url), "utf8");
  const command = "git status --porcelain -- app/corpus";
  assert.ok(workflow.includes(command), "refresh.yml checks for changes with git status");

  const dir = await mkdtemp(join(tmpdir(), "refresh-test-"));
  const git = (...args) => spawnSync("git", ["-c", "core.hooksPath=/dev/null", "-c", "user.name=Synthetic", "-c", "user.email=synthetic@example.invalid", ...args], { cwd: dir, encoding: "utf8" });
  git("init", "-q");
  await mkdir(join(dir, "app/corpus"), { recursive: true });
  await writeFile(join(dir, "app/corpus/existing.md"), "existing");
  git("add", ".");
  git("commit", "-qm", "synthetic fixture");
  const changed = () => spawnSync("sh", ["-c", command], { cwd: dir, encoding: "utf8" }).stdout.trim() !== "";

  assert.equal(changed(), false);
  await writeFile(join(dir, "app/corpus/new-faq.md"), "new synthetic document");
  assert.equal(changed(), true, "untracked-only addition");
  git("add", ".");
  git("commit", "-qm", "add");
  git("rm", "-q", "--cached", "app/corpus/existing.md");
  spawnSync("rm", [join(dir, "app/corpus/existing.md")]);
  git("reset", "-q");
  assert.equal(changed(), true, "deletion");
});
