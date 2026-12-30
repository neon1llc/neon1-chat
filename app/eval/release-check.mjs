// app/eval/release-check.mjs - Stops a production release the recorded answer test doesn't stand behind. Free: it reads
// saved results and the checkout, and calls no model. scripts/deploy-prod.sh runs it.
//
// The newest judged baseline must have tested what is being released (the code that shapes a reply, the corpus, the
// model and its settings, every question) and must pass the gate against the one before it.
//
// Usage: node app/eval/release-check.mjs                      exits 1 when the release should stop
//        node app/eval/release-check.mjs override "reason"    lets this exact code through; commit override.json

import { createHash } from "node:crypto";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { readCorpus } from "../src/corpus.mjs";
import { gate, judgedBaselines } from "./gate.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const sha256 = (text) => createHash("sha256").update(text).digest("hex");
const read = (root, path) => readFileSync(join(root, path), "utf8");

// ---- What a run tested, and what a release would ship ----

// The files that shape a reply: chat.mjs and everything it imports from beside itself
export function replyFiles(root = ROOT) {
  const seen = new Set();
  const walk = (name) => {
    if (seen.has(name)) return;
    seen.add(name);
    for (const [, next] of read(root, `app/src/${name}`).matchAll(/from "\.\/([\w-]+\.mjs)"/g)) walk(next);
  };
  walk("chat.mjs");
  return [...seen].sort();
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
  const corpus = readCorpus(pathToFileURL(join(root, "app/corpus/"))).digest;
  return { code: sha256(files.join("")), corpus, ...settings };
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
  const ids = JSON.parse(read(root, "app/eval/questions.json")).questions.map((q) => q.id);
  const why = reasons(runs, now, ids);
  const id = releaseId(now, files[0] ? basename(files[0]) : null);
  const saved = join(dir, "override.json");
  const override = existsSync(saved) ? JSON.parse(readFileSync(saved, "utf8")) : null;
  return { why, id, last: files[0] ? basename(files[0]) : null, override: override?.release === id && override.reason ? override : null };
}

function main([command, reason]) {
  const result = check();
  if (command === "override") {
    if (!reason?.trim()) return console.error('Say why: release-check.mjs override "reason"'), 2;
    const record = { release: result.id, on: new Date().toISOString(), reason: reason.trim(), past: result.why };
    writeFileSync(join(ROOT, "app/eval/override.json"), `${JSON.stringify(record, null, 2)}\n`);
    return console.log("Written to app/eval/override.json. Commit it with the release."), 0;
  }
  if (!result.why.length) return console.log(`answer check: pass (${result.last})`), 0;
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
