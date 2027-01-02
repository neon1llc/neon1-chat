// app/test/src-logic-coverage.test.mjs - Validation and counting behavior in source modules without direct tests.
import { test } from "node:test";
import assert from "node:assert/strict";
import { release } from "../src/release.mjs";
import { answerFields } from "../src/verify.mjs";
import { readRules, requestSigns, rowUpdate, score, TOTALS_DAYS } from "../src/vendor/request-signs/index.js";

test("release reports the served corpus when no packaged release is present", () => {
  assert.deepEqual(release("digest"), { commit: "unpackaged", corpus: "digest" });
});

test("verify answers keep only fields with supported shapes", () => {
  assert.equal(answerFields(null), undefined);
  assert.deepEqual(answerFields({ id: "a", nonce: 8, answer: 2.5, signals: { keys: "4", pointers: 2, webdriver: 1 }, monitoring: true }), {
    id: "a",
    nonce: undefined,
    signals: { keys: 4, pointers: 2, touches: 0, webdriver: false },
  });
  assert.deepEqual(answerFields({ answer: 2, monitoring: false }), { id: undefined, nonce: undefined, answer: 2, monitoring: false });
});

test("request sign rules reject invalid entries and score visible matching headers", () => {
  const base = { v: 1, sees: { neo: [["", ["x-extra"]]] }, signs: [] };
  assert.throws(() => readRules(JSON.stringify({ ...base, v: 2 }), "neo"), /version 1/);
  assert.throws(() => readRules(JSON.stringify({ ...base, sees: {} }), "neo"), /what this API sees/);
  assert.throws(() => readRules(JSON.stringify({ ...base, signs: [{ w: 0, is: { accept: "." } }] }), "neo"), /weight/);
  assert.throws(() => readRules(JSON.stringify({ ...base, signs: [{ w: 1, always: true }] }), "neo"), /unknown part/);
  const rules = readRules(JSON.stringify({
    ...base,
    named: "trusted",
    signs: [
      { w: 35, method: "POST", is: { accept: "json" }, none: ["x-extra"], minute: { asked: 2 } },
      { w: 90, is: { "user-agent": "." } },
    ],
  }), "neo");
  assert.equal(score(rules, { headers: { "user-agent": "trusted service" }, method: "GET", minute: {} }), "named");
  assert.equal(score(rules, { headers: { accept: "application/json" }, method: "POST", minute: { asked: 2 } }), 35);
  assert.equal(score(rules, { headers: { accept: "application/json", "x-extra": "seen" }, method: "POST", minute: { asked: 2 } }), 0);
});

test("request counting passes non-web events through and records web requests", async () => {
  let now = Date.parse("2027-01-01T05:00:00Z");
  const writes = [];
  const around = requestSigns({
    api: "neo",
    rules: JSON.stringify({ v: 1, sees: { neo: [] }, signs: [{ w: 20, minute: { refused: 1 } }] }),
    write: async (hour, counts) => writes.push({ hour, counts }),
    now: () => now,
    wait: 0,
  }).around(async (event) => ({ statusCode: event.statusCode ?? 200 }));
  assert.deepEqual(await around({ statusCode: 204 }), { statusCode: 204 });
  const event = { rawPath: "/chat", headers: { "user-agent": "browser" }, requestContext: { http: { method: "POST", sourceIp: "198.51.100.7" } } };
  assert.deepEqual(await around({ ...event, statusCode: 400 }), { statusCode: 400 });
  now += 1_000;
  assert.deepEqual(await around({ ...event, statusCode: 200 }), { statusCode: 200 });
  assert.deepEqual(writes.map(({ counts }) => counts), [{ s0: 1 }, { s20: 1 }]);
  assert.equal(writes[0].hour, "2027-01-01T05");
});

test("DynamoDB rows add each count and retain them for the configured period", () => {
  const item = rowUpdate({ table: "counts", key: { pk: "SIGNS#hour" }, hour: "2027-01-01T05", counts: { s0: 2, refused: 1 } });
  assert.equal(item.TableName, "counts");
  assert.deepEqual(item.Key, { pk: { S: "SIGNS#hour" } });
  assert.equal(item.UpdateExpression, "SET #ttl = :ttl ADD #c0 :c0, #c1 :c1");
  assert.equal(item.ExpressionAttributeValues[":ttl"].N, String(Date.parse("2027-01-01T05:00:00Z") / 1000 + TOTALS_DAYS * 86_400));
  assert.deepEqual(item.ExpressionAttributeValues[":c1"], { N: "1" });
});
