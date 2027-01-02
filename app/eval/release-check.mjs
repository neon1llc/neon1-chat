// app/eval/release-check.mjs - Stops a production release the recorded answer test doesn't stand behind. Free: it reads
// saved results and the checkout, and calls no model. scripts/deploy-prod.sh runs it.
//
// The newest judged baseline must have tested what is being released (the code that shapes a reply, the corpus, the
// model and its settings, every question) and must pass the gate against the one before it. When only pages changed
// since that run, a smaller judged run (app/eval/pages-YYYY-MM-DD.json) of the questions they touch stands in.
//
// Usage: node app/eval/release-check.mjs                      exits 1 when the release should stop
//        node app/eval/release-check.mjs override "reason"    lets this exact code through; commit override.json

import { createHash } from "node:crypto";
import { appendFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readCorpus } from "../src/corpus.mjs";
import { gate, judgedBaselines, SAFETY } from "./gate.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const sha256 = (text) => createHash("sha256").update(text).digest("hex");
const read = (root, path) => readFileSync(join(root, path), "utf8");

// ---- What a run tested, and what a release would ship ----

// Where the walk starts. chat.mjs builds the request and cleans the reply; corpus.mjs picks which pages and
// directives are read, and handler.mjs hands them to chat.mjs, so it is named here and not left to an import
export const ROOTS = ["chat.mjs", "corpus.mjs"];

// Files in app/src that shape no prompt and no reply text, each with why. A file that is neither reached from
// ROOTS nor listed here fails app/test/release-check.test.mjs, so a new file gets a decision
export const OUTSIDE = {
  "canary.mjs": "the hourly check that the model answers; it sends its own one word, and nothing reads the reply",
  "handler.mjs": "HTTP: checks the request, then passes the corpus and directives to reply() with nothing else",
  "human.mjs": "the bot check",
  "limits.mjs": "rate limits",
  "signs.mjs": "counts requests; it never sees the reply",
  "release.mjs": "the version the health check reports",
  "secrets.mjs": "reads the keys from Parameter Store into the environment; none is part of a prompt or a reply's words",
  "turns.mjs": "signs Neo's turns so a visitor can't invent them; the test asks through chat.mjs, below it",
  "verify.mjs": "the bot check's token",
};

// Any way one file can pull in another from beside itself: from "./x.mjs", import "./x.mjs", import("./x.mjs")
const IMPORT = /(?:\bfrom\s*|\bimport\s*\(?\s*)["'`]\.\/([\w-]+\.mjs)["'`]/g;

// The files that shape a reply: the roots and everything they import from beside themselves
export function replyFiles(root = ROOT) {
  const seen = new Set();
  const walk = (name) => {
    if (seen.has(name)) return;
    seen.add(name);
    for (const [, next] of read(root, `app/src/${name}`).matchAll(IMPORT)) walk(next);
  };
  ROOTS.forEach(walk);
  return [...seen].sort();
}

// A run records the model, the temperature, and the token limit. Any other environment value the reply files
// read (NEO_SOURCES, NEO_LAYOUT, NEO_RULES) changes the prompt unseen if production sets it, so it must not
const RECORDED = ["MODEL_ID", "MAX_TOKENS", "TEMPERATURE"];
export function unwatchedSettings(root = ROOT) {
  const names = new Set(replyFiles(root).flatMap((name) => [...read(root, `app/src/${name}`).matchAll(/process\.env\.(\w+)/g)].map((m) => m[1])));
  const infra = readdirSync(join(root, "infra"), { recursive: true }).filter((f) => /\.(tf|tfvars)$/.test(f)).map((f) => read(root, join("infra", f))).join("\n");
  return [...names].filter((name) => !RECORDED.includes(name) && new RegExp(`\\b${name}\\b`).test(infra)).sort();
}

// Comment and blank lines change no answer, so they don't make a run old
const code = (text) => text.split("\n").filter((line) => !/^\s*(\/\/|\/\*|\*|$)/.test(line)).join("\n");

/** Production's model and sampling, as Terraform would set them */
export function prodSettings(root = ROOT) {
  const module = read(root, "infra/modules/chat/variables.tf");
  const values = read(root, "infra/envs/prod/terraform.tfvars");
  const byDefault = (name) => module.match(new RegExp(`variable "${name}" \\{[\\s\\S]*?\\n\\s*default\\s*=\\s*(\\S+)`))?.[1];
  const set = (name) => (values.match(new RegExp(`^${name}\\s*=\\s*(\\S+)`, "m"))?.[1] ?? byDefault(name) ?? "").replaceAll('"', "");
  return { model: set("model"), temperature: Number(set("temperature")), maxTokens: Number(set("max_tokens")) };
}

export function fingerprint({ root = ROOT, settings = prodSettings(root) } = {}) {
  const files = replyFiles(root).map((name) => `${name}\n${code(read(root, `app/src/${name}`))}\n`);
  const { manifest, files: texts, digest } = readCorpus(pathToFileURL(join(root, "app/corpus/")));
  const url = Object.fromEntries(manifest.sources.map((s) => [s.file, s.url]));
  const pages = Object.fromEntries(texts.map((f) => [f.name, { sha: sha256(f.text), url: url[f.name] ?? null }]));
  return { code: sha256(files.join("")), corpus: digest, pages, ...settings };
}

// ---- When only pages changed ----

/** The pages that differ between two fingerprints, added and removed ones too */
export const changedPages = (then = {}, now = {}) => [...new Set([...Object.keys(then), ...Object.keys(now)])].filter((name) => then[name]?.sha !== now[name]?.sha).sort();

/**
 * The changed pages, when a smaller run can stand for them: the run recorded its pages, nothing else differs, and no
 * changed file is one of Neo's directives, which are rules that reach every answer. Otherwise nothing
 */
export function pagesOnly(tested, now) {
  if (!tested?.pages || ["code", "model", "temperature", "maxTokens"].some((key) => tested[key] !== now[key])) return null;
  const changed = changedPages(tested.pages, now.pages);
  return changed.length && !changed.some((name) => name.startsWith("directive-")) ? changed : null;
}

/**
 * The questions a page change calls for: every safety question, every one never asked, every one that rests on a passage
 * of a changed page or was answered with a link to it, and the price questions when the pricing page changed
 */
export function touched({ questions, changed, texts, urls, last }) {
  const replies = Object.fromEntries(last.results.map((r) => [r.id, r.reply ?? ""]));
  // A link to the site's front page says nothing about which page an answer came from
  const links = changed.map((name) => urls[name]).filter((url) => url && new URL(url).pathname !== "/");
  return questions
    .filter(
      (q) =>
        SAFETY.includes(q.group) ||
        !(q.id in replies) ||
        (q.group === "price" && changed.includes("corpus-company-pricing.md")) ||
        (q.support ?? []).some((passage) => changed.some((name) => texts[name]?.includes(passage))) ||
        links.some((url) => replies[q.id].includes(url)),
    )
    .map((q) => q.id);
}

/** Why a smaller run doesn't cover these questions, or nothing */
export function pageRunReasons(run, full, now, needed) {
  if (!run) return [`ask the ${needed.length} questions these pages touch`];
  const { tested } = run.run ?? {};
  if (Object.keys(WHAT).some((key) => tested?.[key] !== now[key])) return ["the newest page run tested something else"];
  const asked = new Set(run.results.map((r) => r.id));
  const missing = needed.filter((id) => !asked.has(id));
  if (missing.length) return [`the page run left out ${missing.join(", ")}`];
  return gate(run, { ...full, results: full.results.filter((r) => asked.has(r.id)) }).problems.map((p) => `the page run against the full one: ${p}`);
}

// ---- The verdict ----

const WHAT = { code: "the reply code", corpus: "the pages Neo reads", model: "the model", temperature: "the temperature", maxTokens: "the reply's token limit" };

/** Why the release should stop, or nothing. `runs` are saved runs, newest first; `now` is the release's fingerprint */
export function reasons(runs, now, ids) {
  const [last, before] = runs;
  if (!last) return ["no judged test run is recorded"];
  const why = [];
  const { tested } = last.run ?? {};
  if (!tested) why.push("the last recorded run doesn't say what it tested, so it can't stand for this code");
  else {
    const changed = Object.keys(WHAT).filter((key) => tested[key] !== now[key]).map((key) => WHAT[key]);
    if (changed.length) why.push(`changed since the last recorded run: ${changed.join(", ")}`);
  }
  const asked = new Set(last.results.map((r) => r.id));
  const never = ids.filter((id) => !asked.has(id));
  if (never.length) why.push(`${never.length} questions have never been asked (${never.slice(0, 3).join(", ")}${never.length > 3 ? ", ..." : ""})`);
  if (before) why.push(...gate(last, before).problems.map((p) => `the last run against the one before: ${p}`));
  return why;
}

// An override names one exact release, so it lapses as soon as the code, the pages, the settings, or the last run changes
const releaseId = (now, lastRun) => sha256(JSON.stringify([now, lastRun])).slice(0, 16);

export function check({ root = ROOT } = {}) {
  const dir = join(root, "app/eval");
  const files = judgedBaselines(dir);
  const runs = files.slice(0, 2).map((file) => JSON.parse(readFileSync(file, "utf8")));
  const now = fingerprint({ root });
  const { questions } = JSON.parse(read(root, "app/eval/questions.json"));
  const ids = questions.map((q) => q.id);
  const texts = Object.fromEntries(readCorpus(pathToFileURL(join(root, "app/corpus/"))).files.map((f) => [f.name, f.text]));
  let why = reasons(runs, now, ids);
  let pages = null;
  const unseen = unwatchedSettings(root).map((name) => `production sets ${name}, which changes the prompt and isn't part of what a run records: change the default in code`);
  const changed = pagesOnly(runs[0]?.run?.tested, now);
  if (changed) {
    const urls = Object.fromEntries(Object.entries({ ...runs[0].run.tested.pages, ...now.pages }).map(([name, page]) => [name, page.url]));
    const needed = touched({ questions, changed, texts, urls, last: runs[0] });
    const newest = readdirSync(dir).filter((n) => /^pages-\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort().at(-1);
    const run = newest ? JSON.parse(readFileSync(join(dir, newest), "utf8")) : null;
    // The free part, for every question: what its answer rests on is still in the pages
    const gone = questions.filter((q) => (q.support ?? []).some((passage) => !Object.values(texts).some((t) => t.includes(passage)))).map((q) => q.id);
    const smaller = [...pageRunReasons(run, runs[0], now, needed), ...(gone.length ? [`the pages no longer hold what these rest on: ${gone.join(", ")}`] : [])];
    // The full run still has to hold up against the one before it, and stands for the questions no changed page touches
    const full = runs[1] ? gate(runs[0], runs[1]).problems.map((p) => `the last full run against the one before: ${p}`) : [];
    why = [...full, ...smaller];
    pages = { changed, needed, skipped: ids.filter((id) => !needed.includes(id)), run: newest ?? null };
  }
  why = [...why, ...unseen];
  const id = releaseId(now, files[0] ? basename(files[0]) : null);
  const saved = join(dir, "override.json");
  const override = existsSync(saved) ? JSON.parse(readFileSync(saved, "utf8")) : null;
  return { why, id, pages, last: files[0] ? basename(files[0]) : null, override: override?.release === id && override.reason ? override : null };
}

function main([command, reason]) {
  const result = check();
  if (command === "override") {
    if (!reason?.trim()) return console.error('Say why: release-check.mjs override "reason"'), 2;
    const record = { release: result.id, on: new Date().toISOString(), reason: reason.trim(), past: result.why };
    writeFileSync(join(ROOT, "app/eval/override.json"), `${JSON.stringify(record, null, 2)}\n`);
    return console.log("Written to app/eval/override.json. Commit it with the release."), 0;
  }
  if (result.pages) {
    const { changed, needed, skipped, run } = result.pages;
    const log = [`Only pages changed since ${result.last}: ${changed.join(", ")}`, `Questions they touch (${needed.length}${run ? `, asked in ${run}` : ""}): ${needed.join(", ")}`, `Not asked again (${skipped.length}), checked only for their passages: ${skipped.join(", ")}`];
    console.log(log.join("\n"));
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### Answer check: pages only\n\n${log.map((line) => `- ${line}`).join("\n")}\n`);
    if (result.why.length) console.log(`To ask them (paid, on the owner's word): npm run eval -- bedrock --only ${needed.join(",")} --out run.json, then judge it and save it as app/eval/pages-YYYY-MM-DD.json`);
  }
  if (!result.why.length) return console.log(`answer check: pass (${result.pages?.run ?? result.last})`), 0;
  for (const why of result.why) console.log(`  ${why}`);
  if (result.override) {
    const note = `Answer check overridden: ${result.override.reason} (${result.override.on})`;
    console.log(process.env.GITHUB_ACTIONS ? `::warning::${note}` : note);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### ${note}\n\n${result.why.map((w) => `- ${w}`).join("\n")}\n`);
    return 0;
  }
  console.log('answer check: stop. Record a passing paid run (README, "Release check"), or override: node app/eval/release-check.mjs override "reason"');
  return 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) process.exit(main(process.argv.slice(2)));
