// app/test/release-check.test.mjs - The release check over saved results, and the settings it depends on.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { check, fingerprint, prodSettings, reasons, replyFiles } from "../eval/release-check.mjs";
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
  for (const name of ["chat.mjs", "prompt.mjs", "claims.mjs", "prices.mjs", "contract.mjs"]) assert.ok(files.includes(name), name);
  assert.ok(!files.includes("handler.mjs"));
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
    const let_through = exit();
    assert.equal(let_through.code, 0);
    assert.match(let_through.out, /overridden: a hotfix/);
    writeFileSync(prompt, `${readFileSync(prompt, "utf8")}export const AGAIN = 2;\n`);
    assert.equal(exit().code, 1);
    assert.equal(check({ root }).override, null);
    assert.notEqual(fingerprint({ root }).code, fingerprint().code);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
