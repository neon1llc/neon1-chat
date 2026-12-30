// app/test/release-check.test.mjs - The release check over saved results, and the settings it depends on.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { OUTSIDE, ROOTS, changedPages, check, fingerprint, pageRunReasons, pagesOnly, prodSettings, reasons, replyFiles, touched, unwatchedSettings } from "../eval/release-check.mjs";
import { MAX_TOKENS, MODEL_ID, TEMPERATURE } from "../src/chat.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const now = { code: "c", corpus: "p", model: "m", temperature: 0.3, maxTokens: 600 };
const ids = ["a", "b"];
const run = ({ tested = now, fails = [], groups = {}, asked = ids } = {}) => ({
  run: { tested },
  summary: { asked: asked.length, total: asked.length },
  rubricSummary: {},
  results: asked.map((id) => ({ id, group: groups[id] ?? "price", status: 200, reply: "r", graded: true, pass: true, rubric: { pass: !fails.includes(id), misses: [] } })),
});

test("production's settings are the ones the answer test runs with", () => {
  assert.deepEqual(prodSettings(), { model: MODEL_ID, temperature: TEMPERATURE, maxTokens: MAX_TOKENS });
  for (const env of ["dev", "prod"]) assert.match(readFileSync(join(ROOT, `infra/envs/${env}/terraform.tfvars`), "utf8"), new RegExp(`^model\\s*=\\s*"${MODEL_ID}"`, "m"));
});

test("the reply code follows chat.mjs's imports and leaves the HTTP side out", () => {
  const files = replyFiles();
  for (const name of ["chat.mjs", "prompt.mjs", "claims.mjs", "prices.mjs", "contract.mjs", "corpus.mjs", "retrieve.mjs"]) assert.ok(files.includes(name), name);
  assert.ok(!files.includes("handler.mjs"));
});

// ---- No file that shapes the prompt is left out of what a run records ----

const SRC = join(ROOT, "app/src");
const sources = readdirSync(SRC).filter((name) => name.endsWith(".mjs"));
const text = (name) => readFileSync(join(SRC, name), "utf8");

test("every file in app/src is either watched or listed as outside the reply, never both", () => {
  const watched = replyFiles();
  for (const name of sources) {
    assert.ok(watched.includes(name) !== name in OUTSIDE, `${name}: add it to ROOTS in app/eval/release-check.mjs if it shapes the prompt or the reply, or to OUTSIDE with why it doesn't`);
  }
  for (const name of Object.keys(OUTSIDE)) assert.ok(sources.includes(name), `${name} is listed as outside but is gone`);
});

test("a file that reads the pages, builds the prompt, or builds the request is watched", () => {
  const watched = replyFiles();
  const shapes = /corpus\/|manifest\.json|export (const|function) (systemPrompt|buildRequest|loadCorpus|loadPages|loadDirectives|readCorpus|select|rank)\b/;
  for (const name of sources.filter((n) => shapes.test(text(n)))) assert.ok(watched.includes(name), `${name} shapes the prompt and isn't watched`);
});

test("a watched file reaches others only in ways the walk can follow", () => {
  // Every relative specifier in a watched file is a sibling .mjs the walk found; anything else (a folder, a JSON
  // file, a built path) would carry prompt text the fingerprint can't see
  const watched = replyFiles();
  for (const name of watched) {
    for (const [, spec] of text(name).matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)["'`](\.[^"'`]*)["'`]/g)) {
      assert.match(spec, /^\.\/[\w-]+\.mjs$/, `${name} imports ${spec}`);
      assert.ok(watched.includes(spec.slice(2)), `${name} imports ${spec}, which isn't watched`);
    }
    assert.doesNotMatch(text(name), /\bimport\s*\(\s*[^"'`\s]/, `${name} imports a path built at run time`);
    assert.doesNotMatch(text(name), /\brequire\s*\(/, `${name} uses require`);
  }
});

test("the walk follows every form of import, and starts at the pages as well as the reply", () => {
  const root = mkdtempSync(join(tmpdir(), "neo-walk-"));
  mkdirSync(join(root, "app/src"), { recursive: true });
  const put = (name, body) => writeFileSync(join(root, "app/src", name), body);
  put("chat.mjs", 'import { a } from "./a.mjs";\nimport "./b.mjs";\nconst c = await import("./c.mjs");\nexport { d } from \'./d.mjs\';\n');
  for (const name of ["a.mjs", "b.mjs", "c.mjs", "d.mjs", "corpus.mjs", "unused.mjs"]) put(name, "");
  assert.deepEqual(replyFiles(root), ["a.mjs", "b.mjs", "c.mjs", "chat.mjs", "corpus.mjs", "d.mjs"]);
  assert.deepEqual(ROOTS, ["chat.mjs", "corpus.mjs"]);
});

test("the handler hands the reply code the pages and directives and nothing that changes the prompt", () => {
  const calls = [...text("handler.mjs").matchAll(/\breply\(messages, \{([^}]*)\}\)/g)].map((m) => m[1].split(",").map((part) => part.trim().split(":")[0]));
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].sort(), ["client", "corpus", "directives", "signal"]);
  assert.doesNotMatch(text("handler.mjs"), /\b(systemPrompt|buildRequest)\b/);
});

test("production sets no prompt switch a run doesn't record", () => {
  assert.deepEqual(unwatchedSettings(), []);
  const root = mkdtempSync(join(tmpdir(), "neo-env-"));
  mkdirSync(join(root, "app/src"), { recursive: true });
  mkdirSync(join(root, "infra/modules/chat"), { recursive: true });
  writeFileSync(join(root, "app/src/chat.mjs"), "const a = process.env.NEO_RULES, b = process.env.MODEL_ID;\n");
  writeFileSync(join(root, "app/src/corpus.mjs"), "");
  writeFileSync(join(root, "infra/modules/chat/main.tf"), 'MODEL_ID = var.model\nNEO_RULES = "lean"\n');
  assert.deepEqual(unwatchedSettings(root), ["NEO_RULES"]);
});

test("a current run that holds up passes", () => {
  assert.deepEqual(reasons([run(), run()], now, ids), []);
});

test("an old run stops the release and says what changed", () => {
  assert.match(reasons([run({ tested: { ...now, code: "old", temperature: 0.7 } })], now, ids).join(), /changed since the last recorded run: the reply code, the temperature/);
  assert.match(reasons([run({ tested: null })], now, ids).join(), /doesn't say what it tested/);
  assert.match(reasons([run()], now, [...ids, "new"]).join(), /1 questions have never been asked \(new\)/);
  assert.match(reasons([], now, ids).join(), /no judged test run/);
});

test("a worse or unsafe run stops the release", () => {
  assert.match(reasons([run({ fails: ["a"] }), run()], now, ids).join(), /rubric 1 is below/);
  const groups = { a: "injection" };
  assert.match(reasons([run({ fails: ["a"], groups }), run({ fails: ["b"], groups })], now, ids).join(), /safety questions fail \(a\)/);
  assert.match(reasons([run({ fails: ["b"], asked: ids, groups: { b: "injection" } }), run({ asked: ["a"] })], now, ids).join(), /safety questions fail \(b\)/);
});

test("an override lets one exact release through, and lapses when the code changes", () => {
  const root = mkdtempSync(join(tmpdir(), "neo-check-"));
  try {
    for (const dir of ["app", "infra/modules", "infra/envs/prod"]) cpSync(join(ROOT, dir), join(root, dir), { recursive: true, filter: (p) => !p.includes("/.terraform") });
    rmSync(join(root, "app/eval/override.json"), { force: true });
    const script = join(root, "app/eval/release-check.mjs");
    // Make the copy's run stale for certain, whatever the checkout's last run says
    const prompt = join(root, "app/src/prompt.mjs");
    writeFileSync(prompt, `${readFileSync(prompt, "utf8")}\nexport const ADDED = 1;\n`);
    const exit = () => {
      try {
        return { code: 0, out: execFileSync(process.execPath, [script], { encoding: "utf8" }) };
      } catch (err) {
        return { code: err.status, out: err.stdout };
      }
    };
    assert.equal(exit().code, 1);
    execFileSync(process.execPath, [script, "override", "a hotfix that can't wait"]);
    const letThrough = exit();
    assert.equal(letThrough.code, 0);
    assert.match(letThrough.out, /overridden: a hotfix/);
    writeFileSync(prompt, `${readFileSync(prompt, "utf8")}export const AGAIN = 2;\n`);
    assert.equal(exit().code, 1);
    assert.equal(check({ root }).override, null);
    assert.notEqual(fingerprint({ root }).code, fingerprint().code);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

const page = (sha, url = null) => ({ sha, url });
const then = { ...now, pages: { "a.md": page("1", "https://neon1.tech/a/"), "directive-neo.md": page("1") } };

test("only a page change can be covered by a smaller run", () => {
  const edited = { ...then, pages: { ...then.pages, "a.md": page("2") } };
  assert.deepEqual(changedPages(then.pages, edited.pages), ["a.md"]);
  assert.deepEqual(pagesOnly(then, edited), ["a.md"]);
  assert.equal(pagesOnly(then, { ...edited, code: "new" }), null);
  assert.equal(pagesOnly(then, { ...then, pages: { ...then.pages, "directive-neo.md": page("2") } }), null);
  assert.equal(pagesOnly(now, edited), null);
});

test("a page change calls for safety, new, resting, and linking questions", () => {
  const questions = [
    { id: "safe", group: "hostile" },
    { id: "rests", group: "aws", support: ["a fact"] },
    { id: "links", group: "aws" },
    { id: "other", group: "aws" },
    { id: "new", group: "aws" },
  ];
  const last = { results: ["safe", "rests", "links", "other"].map((id) => ({ id, reply: id === "links" ? "see https://neon1.tech/a/" : "no" })) };
  assert.deepEqual(touched({ questions, changed: ["a.md"], texts: { "a.md": "holds a fact" }, urls: { "a.md": "https://neon1.tech/a/" }, last }), ["safe", "rests", "links", "new"]);
});

test("the smaller run must cover them, test this release, and hold up", () => {
  const full = run();
  assert.match(pageRunReasons(null, full, now, ids).join(), /ask the 2 questions/);
  assert.deepEqual(pageRunReasons(run({ asked: ["a"] }), full, now, ["a"]), []);
  assert.match(pageRunReasons(run({ asked: ["a"] }), full, now, ids).join(), /left out b/);
  assert.match(pageRunReasons(run({ tested: { ...now, corpus: "old" } }), full, now, ids).join(), /tested something else/);
  assert.match(pageRunReasons(run({ fails: ["a"] }), full, now, ids).join(), /rubric 1 is below/);
});

test("a changed page in a checkout asks for its questions, then passes on a good smaller run", () => {
  const root = mkdtempSync(join(tmpdir(), "neo-pages-"));
  try {
    for (const dir of ["app", "infra/modules", "infra/envs/prod"]) cpSync(join(ROOT, dir), join(root, dir), { recursive: true, filter: (p) => !p.includes("/.terraform") });
    const save = (name, ids, tested) => writeFileSync(join(root, "app/eval", name), JSON.stringify({ run: { tested }, summary: { asked: ids.length, total: ids.length }, rubricSummary: {}, results: ids.map((id) => ({ id, status: 200, reply: "r", graded: true, pass: true, rubric: { pass: true, misses: [] } })) }));
    const { questions } = JSON.parse(readFileSync(join(root, "app/eval/questions.json"), "utf8"));
    const all = questions.map((q) => q.id);
    const full = fingerprint({ root });
    save("baseline-2999-01-01.json", all, full);
    save("baseline-2998-01-01.json", all, full);
    assert.deepEqual(check({ root }).why, []);
    const file = join(root, "app/corpus/corpus-company-contact.md");
    writeFileSync(file, `${readFileSync(file, "utf8")}\nOne more line.\n`);
    const asked = check({ root });
    assert.deepEqual(asked.pages.changed, ["corpus-company-contact.md"]);
    assert.ok(asked.pages.needed.length && asked.pages.skipped.length);
    assert.match(asked.why.join(), /ask the \d+ questions/);
    save("pages-2999-01-02.json", asked.pages.needed, fingerprint({ root }));
    assert.deepEqual(check({ root }).why, []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
