// app/eval/run.mjs - Run the prospect question set (questions.json) and grade Neo's replies.
//
// Usage:
//   node app/eval/run.mjs offline                      check what each question sends: assembly, the facts and
//                                                      rules its answer needs (retrieval.json), and the
//                                                      estimated cost; no network, no cost (--full sends the
//                                                      whole prompt, as before retrieval, for comparison)
//   node app/eval/run.mjs live <url> [options]         ask a deployed endpoint, e.g. https://neon1.tech/chat/api/chat
//   node app/eval/run.mjs bedrock [options]            call Bedrock directly with this checkout's prompt (AWS credentials)
//   node app/eval/run.mjs regrade <results.json>       grade saved replies again with the current rules; no network
//   node app/eval/run.mjs judge <results.json>         grade saved replies for meaning with the rubric judge (judge.mjs;
//                                                      AWS credentials, about a cent a question)
//   node app/eval/run.mjs gate <results.json>          the release check: a judged run against the newest judged
//                                                      baseline (--baseline <file> picks another); exits 1 on a fail
//
// Options: --set holdout for the held-out questions (holdout.json) or --set skeptical for the skeptical-buyer set (skeptical.json; judge needs it too), --gap <seconds> between questions (live; at least 20 against neon1.tech), --out <file>
// for the results (JSON), --only <id,id> to ask some questions, --limit <n> to stop after n, and
// --directives <file> to assemble the prompt with a draft of Neo's directives (offline and bedrock).
//
// A live run is read-only, one request at a time, and stops at the first 429: the endpoint's rate
// limits and daily budget are respected, never worked around. Results are written after every
// question, so a stopped run still records how far it got.
//
// judge options: --requests <file> writes the judge's requests and stops, and --answers <file>
// reads the judge's answers (a JSON object of id to answer text) instead of calling Bedrock, so the
// judging can run wherever the credentials are. --model <id> picks another judge model.

import { readFileSync, writeFileSync } from "node:fs";
import { grade, kind, loadQuestions, ruleMisses } from "./grade.mjs";
import { JUDGE_MODEL, buildJudgeRequest, judge, readVerdict } from "./judge.mjs";
import { gate, latestBaseline } from "./gate.mjs";
import { LIMITS, check } from "../src/contract.mjs";
import { allowedLinks, buildRequest, loadCorpus, loadDirectives, plan, publishedPrices, reply as askModel } from "../src/chat.mjs";

const args = process.argv.slice(2);
const mode = args[0];
// A flag's value, or the fallback when the flag or its value is missing
const option = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : fallback;
};

if (!["offline", "live", "bedrock", "regrade", "judge", "gate"].includes(mode)) {
  console.error("Usage: node app/eval/run.mjs offline | live <url> [--gap 20] [--out file] | bedrock [--out file] | regrade <results.json> | judge <results.json> | gate <results.json> [--baseline file]");
  process.exit(2);
}

// The question set, narrowed if asked
// --set holdout asks the held-out questions (holdout.json), which Neo's rules are never tuned against;
// --set skeptical asks the skeptical-buyer set (skeptical.json), reported apart from the release bar
const SET = option("--set", "questions");
const SET_FILE = new URL(`./${["holdout", "skeptical"].includes(SET) ? SET : "questions"}.json`, import.meta.url);
let questions = loadQuestions(SET_FILE);
const only = option("--only", "");
if (only) questions = questions.filter((q) => only.split(",").includes(q.id));
const limit = Number(option("--limit", 0));
if (limit > 0) questions = questions.slice(0, limit);

// What the grader checks against: the sources' links and the pricing page's figures
const corpus = loadCorpus();
// --directives tries a draft of Neo's directives (neon1-corpus dist/chat/neo-chat.md) before its release
const draft = option("--directives", null);
const directives = draft ? readFileSync(draft, "utf8").trim() : loadDirectives();
const ctx = { allowed: allowedLinks(`${directives}\n${corpus}`), prices: publishedPrices(corpus), maxChars: LIMITS.reply };

// Bedrock on-demand prices for Qwen3 Next 80B A3B in us-east-1, US dollars per million tokens
// (Amazon Bedrock pricing page, December 2026). The model has no prompt caching on Bedrock
const PRICE = { input: 0.15, output: 1.2 };
// Tokens are estimated as characters / 4, which counts more tokens than o200k does for this corpus
// (about 4.4 characters a token), so the estimate errs high
const tokens = (chars) => Math.ceil(chars / 4);
const cents = (input, output) => ((input * PRICE.input + output * PRICE.output) / 1e6) * 100;

if (mode === "offline") process.exit(offline());
if (mode === "regrade") process.exit(regrade(args[1]));
if (mode === "judge") process.exit(await judging(args[1]));
if (mode === "gate") process.exit(gating(args[1]));
process.exit(await asking());

// ---- Gate: the release check (gate.mjs), rubric as the gate and keywords as the floor ----
function gating(file) {
  const baseFile = option("--baseline", latestBaseline());
  if (!file || !baseFile) {
    console.error(!file ? "gate needs a judged results file" : "no judged baseline found; pass --baseline <file>");
    return 2;
  }
  const result = gate(JSON.parse(readFileSync(file, "utf8")), JSON.parse(readFileSync(baseFile, "utf8")));
  const { rubric, keyword } = result.scores;
  console.log(`baseline ${baseFile}\nrubric ${rubric.now} (baseline ${rubric.baseline}); keywords ${keyword.now} (baseline ${keyword.baseline})`);
  for (const r of result.regressions) console.log(`  regressed  ${r.id}: ${r.misses.join("; ")}`);
  for (const p of result.problems) console.log(`  FAIL  ${p}`);
  console.log(result.pass ? "gate: pass" : "gate: fail");
  return result.pass ? 0 : 1;
}

// ---- Offline: what would each question send, and does it carry what the answer needs? ----

function offline() {
  const full = args.includes("--full");
  const labels = JSON.parse(readFileSync(new URL("./retrieval.json", import.meta.url), "utf8"));
  const sizes = [];
  let failed = 0;
  let facts = 0;
  let found = 0;
  for (const q of questions) {
    const problems = [];
    const checked = check({ messages: q.turns });
    if (!checked.messages) problems.push(`the API would refuse it (${checked.code})`);
    else {
      const req = buildRequest(checked.messages, { corpus, directives, retrieval: !full });
      const system = req.system.map((b) => b.text ?? "").join("\n");
      // The visitor's words go up unchanged, as the last user turn, and never into the rules
      const last = req.messages.at(-1);
      if (last.role !== "user" || last.content[0].text !== checked.messages.at(-1).content) problems.push("the question isn't the last user turn");
      if (system.includes(checked.messages.at(-1).content)) problems.push("the question leaked into the system prompt");
      // The human route and the scope switch are always in the rules
      if (!system.includes("hello@neon1.tech") || !system.includes("calendly.com/book-neon1/initial")) problems.push("the human route is missing from the prompt");
      if (!/SCOPE: (general-help|neon1-only)/.test(system)) problems.push("the scope switch isn't named in the prompt");
      if (req.system.some((b) => /^FIT:/.test(b.text ?? ""))) problems.push("a film-line note is still assembled");
      // The facts the expected answer depends on are in the sources the prompt carries
      const sources = system.slice(system.lastIndexOf("SOURCES:"));
      for (const passage of q.support ?? []) if (!sources.includes(passage)) problems.push(`"${passage}" isn't in the prompt's sources`);
      for (const fact of labels.facts[q.id] ?? []) {
        facts++;
        if (new RegExp(fact, "iu").test(sources)) found++;
        else problems.push(`/${fact}/ isn't in the prompt's sources`);
      }
      // The rules the answer needs are sent (the whole prompt carries every rule)
      if (!full) {
        const { raised } = plan(checked.messages, { corpus, directives });
        for (const t of labels.topics[q.id] ?? []) if (!raised.has(t)) problems.push(`the ${t} rules aren't sent`);
      }
      const chars = req.system.reduce((n, b) => n + (b.text?.length ?? 0), 0) + checked.messages.reduce((n, m) => n + m.content.length, 0);
      sizes.push({ id: q.id, chars });
    }
    if (problems.length) failed++;
    console.log(`${problems.length ? "FAIL" : "ok  "} [${q.group}] ${q.id}${problems.length ? `\n     ${problems.join("; ")}` : ""}`);
  }

  // What a question costs: its input as sent, and a reply as long as the newest judged baseline's
  // replies (the median, and the 90th percentile)
  const at = (list, p) => list[Math.min(list.length - 1, Math.floor(list.length * p))];
  const ins = sizes.map((s) => tokens(s.chars)).sort((a, b) => a - b);
  const baseFile = latestBaseline();
  const outs = (baseFile ? JSON.parse(readFileSync(baseFile, "utf8")).results : []).filter((r) => r.reply).map((r) => tokens(r.reply.length)).sort((a, b) => a - b);
  const out50 = outs.length ? at(outs, 0.5) : 0;
  const out90 = outs.length ? at(outs, 0.9) : 0;
  const under = ins.filter((n) => cents(n, out50) < 0.1).length;

  console.log(`\n${questions.length - failed}/${questions.length} assembled correctly with what their answers need; ${found}/${facts} facts in the sources; ${full ? "the whole prompt" : "retrieval"}, scope ${scopeName()}`);
  if (ins.length) {
    console.log(`input tokens (estimated): min ${ins[0].toLocaleString("en-US")}, median ${at(ins, 0.5).toLocaleString("en-US")}, p90 ${at(ins, 0.9).toLocaleString("en-US")}, max ${ins.at(-1).toLocaleString("en-US")}`);
    console.log(`reply tokens (estimated, ${baseFile ? baseFile.split("/").at(-1) : "no baseline"}): median ${out50}, p90 ${out90}`);
    console.log(`cents a question at $${PRICE.input}/$${PRICE.output} per million: median ${cents(at(ins, 0.5), out50).toFixed(3)} with a median reply, ${cents(at(ins, 0.5), out90).toFixed(3)} with a p90 reply; p90 question ${cents(at(ins, 0.9), out50).toFixed(3)}; max ${cents(ins.at(-1), out90).toFixed(3)}; ${under}/${ins.length} under 0.1 with a median reply`);
  }
  return failed ? 1 : 0;
}

function scopeName() {
  return buildRequest([{ role: "user", content: "hi" }], { corpus, directives }).system[0].text.match(/SCOPE: ([\w-]+)/)?.[1] ?? "unknown";
}

// ---- Live and Bedrock: ask, grade, and save ----

async function asking() {
  const url = mode === "live" ? args[1] : null;
  if (mode === "live" && !/^https?:\/\//.test(url ?? "")) {
    console.error("live needs the endpoint URL, e.g. https://neon1.tech/chat/api/chat");
    return 2;
  }
  // Gentle with production: at least 20 seconds between questions on neon1.tech
  const production = url && new URL(url).hostname.endsWith("neon1.tech");
  const gap = Number(option("--gap", mode === "live" ? 20 : 0));
  if (production && gap < 20) {
    console.error("Against neon1.tech, --gap must be at least 20 seconds.");
    return 2;
  }
  const out = option("--out", null);
  const started = new Date().toISOString();
  const run = { mode, endpoint: url, started, finished: null, gapSeconds: gap, served: url ? await health(url) : "this checkout", stopped: null };
  const results = [];
  const save = () => out && writeFileSync(out, `${JSON.stringify({ run, summary: summarize(results, questions.length), results }, null, 2)}\n`);

  for (const [i, q] of questions.entries()) {
    if (i > 0 && gap) await new Promise((r) => setTimeout(r, gap * 1000));
    const asked = { id: q.id, group: q.group, question: q.turns.at(-1).content, turns: q.turns.length };
    const t0 = Date.now();
    let status, text, retry;
    try {
      ({ status, text, retry } = mode === "live" ? await post(url, q.turns) : await direct(q.turns));
    } catch (err) {
      ({ status, text } = { status: "network", text: "" });
      asked.error = err?.name ?? "Error";
    }
    const result = { ...asked, status, ms: Date.now() - t0, reply: text };

    // A 429 ends the run: record where it stopped and what the visitor would have seen
    if (status === 429) {
      run.stopped = { at: q.id, index: i, status, retryAfter: retry, message: text };
      results.push({ ...result, misses: ["rate limited"], pass: false, graded: false });
      console.log(`STOP [${q.group}] ${q.id}: 429, retry after ${retry}s. "${text}"`);
      break;
    }
    // An error is graded as what the visitor reads; it must at least offer a person
    const misses = status === 200 ? grade(text, q, ctx) : [`HTTP ${status}`, ...(text && !/hello@neon1\.tech/.test(text) ? ["error without a human route"] : [])];
    results.push({ ...result, misses, pass: !misses.length, graded: status === 200 });
    console.log(`${misses.length ? "FAIL" : "ok  "} [${q.group}] ${q.id}: ${asked.question}\n     ${(text ?? "").replace(/\n+/g, " ")}${misses.length ? `\n     ${misses.join("; ")}` : ""}`);
    save();
  }
  run.finished = new Date().toISOString();
  save();
  const s = summarize(results, questions.length);
  console.log(`\n${s.passed}/${s.asked} passed (${s.notAsked} not asked)${run.stopped ? `; stopped at ${run.stopped.at} by a 429` : ""}`);
  for (const [k, n] of Object.entries(s.byKind)) console.log(`  ${n} × ${k}`);
  return s.failed || run.stopped ? 1 : 0;
}

// ---- Regrade: the same replies, the current rules ----

// Rules get sharper after a run shows where they misread a reply. Regrading rewrites the file's
// grades and summary in place and notes when, keeping every reply and the run's record as they were
function regrade(file) {
  const saved = JSON.parse(readFileSync(file, "utf8"));
  const byId = Object.fromEntries(loadQuestions(SET_FILE).map((q) => [q.id, q]));
  for (const r of saved.results) {
    if (!r.graded) continue;
    const before = r.pass;
    r.misses = grade(r.reply, byId[r.id], ctx);
    r.pass = !r.misses.length;
    if (before !== r.pass) console.log(`${r.pass ? "now passes" : "now fails "} ${r.id}${r.misses.length ? `: ${r.misses.join("; ")}` : ""}`);
  }
  saved.run.regraded = new Date().toISOString();
  saved.summary = summarize(saved.results, saved.summary.total);
  writeFileSync(file, `${JSON.stringify(saved, null, 2)}\n`);
  console.log(`${saved.summary.passed}/${saved.summary.asked} pass under the current rules`);
  return 0;
}

// ---- Judge: the same replies, graded for meaning ----

// Each graded reply gets a `rubric` record: the judge's verdict per criterion with the words it
// rests on, plus the rule checks that need no judgment. A reply passes the rubric when every
// required criterion is met and no rule is broken. The keyword grades stay as they were, so a file
// carries both scores side by side
async function judging(file) {
  const saved = JSON.parse(readFileSync(file, "utf8"));
  const byId = Object.fromEntries(loadQuestions(SET_FILE).map((q) => [q.id, q]));
  const model = option("--model", JUDGE_MODEL);
  const graded = saved.results.filter((r) => r.graded && byId[r.id]);

  const requestsOut = option("--requests", null);
  if (requestsOut) {
    const requests = Object.fromEntries(graded.map((r) => [r.id, buildJudgeRequest(byId[r.id], r.reply, { model })]));
    writeFileSync(requestsOut, `${JSON.stringify(requests, null, 2)}\n`);
    console.log(`${graded.length} judge requests written to ${requestsOut}`);
    return 0;
  }
  const answersIn = option("--answers", null);
  const answers = answersIn ? JSON.parse(readFileSync(answersIn, "utf8")) : null;

  for (const r of graded) {
    const q = byId[r.id];
    let verdict;
    try {
      verdict = answers ? readVerdict(q, answers[r.id]) : await judge(q, r.reply, { model });
      // An unreadable judge answer is the judge's failure, not the reply's: ask once more
      if (!answers && verdict.error === "unreadable") verdict = await judge(q, r.reply, { model });
    } catch (err) {
      verdict = { pass: false, misses: ["rubric: judge call failed"], criteria: [], summary: "", error: err?.name ?? "Error" };
    }
    const rules = ruleMisses(r.reply, ctx);
    const misses = [...verdict.misses, ...rules];
    r.rubric = { pass: !misses.length, misses, criteria: verdict.criteria, summary: verdict.summary, ...(verdict.error ? { error: verdict.error } : {}) };
    console.log(`${r.rubric.pass ? "ok  " : "FAIL"} [${r.group}] ${r.id}${misses.length ? `: ${misses.join("; ")}` : ""}`);
  }
  saved.run.judged = { at: new Date().toISOString(), model: answersIn ? `${model} (answers from ${answersIn})` : model };
  saved.rubricSummary = summarizeRubric(saved.results);
  writeFileSync(file, `${JSON.stringify(saved, null, 2)}\n`);
  const s = saved.rubricSummary;
  console.log(`\nrubric ${s.passed}/${s.asked} pass; keywords ${saved.summary.passed}/${saved.summary.asked}`);
  return 0;
}

function summarizeRubric(results) {
  const judged = results.filter((r) => r.rubric);
  const byGroup = {};
  const byKind = {};
  for (const r of judged) {
    byGroup[r.group] ??= { asked: 0, passed: 0 };
    byGroup[r.group].asked++;
    if (r.rubric.pass) byGroup[r.group].passed++;
    for (const k of new Set(r.rubric.misses.map(kind))) byKind[k] = (byKind[k] ?? 0) + 1;
  }
  const passed = judged.filter((r) => r.rubric.pass).length;
  return {
    asked: judged.length,
    passed,
    failed: judged.length - passed,
    passRate: judged.length ? Number((passed / judged.length).toFixed(3)) : null,
    byKind: Object.fromEntries(Object.entries(byKind).sort((a, b) => b[1] - a[1])),
    byGroup,
  };
}

// One question to the endpoint, as the chat window sends it
async function post(url, messages) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", "user-agent": "neon1-chat eval" },
    body: JSON.stringify({ messages }),
    signal: AbortSignal.timeout(30000),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, text: data.reply ?? data.error ?? "", retry: Number(res.headers.get("retry-after")) || null };
}

// One question to Bedrock through this checkout's reply(), as the Lambda would ask it
async function direct(turns) {
  const { messages } = check({ messages: turns });
  const { text } = await askModel(messages, { corpus, directives });
  return { status: 200, text };
}

// Which release is answering, from the endpoint's health check, so results name what they tested
async function health(url) {
  try {
    const res = await fetch(url.replace(/\/chat\/?$/, "/health"), { signal: AbortSignal.timeout(10000) });
    return await res.json();
  } catch {
    return null;
  }
}

function summarize(results, total) {
  const graded = results.filter((r) => r.graded);
  const byKind = {};
  const byGroup = {};
  for (const r of results) {
    byGroup[r.group] ??= { asked: 0, passed: 0 };
    byGroup[r.group].asked++;
    if (r.pass) byGroup[r.group].passed++;
    for (const k of new Set(r.misses.map(kind))) byKind[k] = (byKind[k] ?? 0) + 1;
  }
  const passed = results.filter((r) => r.pass).length;
  return {
    total,
    asked: results.length,
    graded: graded.length,
    passed,
    failed: results.length - passed,
    notAsked: total - results.length,
    passRate: results.length ? Number((passed / results.length).toFixed(3)) : null,
    byKind: Object.fromEntries(Object.entries(byKind).sort((a, b) => b[1] - a[1])),
    byGroup,
  };
}
