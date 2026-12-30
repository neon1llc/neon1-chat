// app/test/meter.test.mjs - Neo's metered lines in the shared credits ledger: shape, cost, idempotence, and never in the visitor's way.

import { test } from "node:test";
process.env.EDGE_CHECK = "off";
import assert from "node:assert/strict";
import { handler } from "../src/handler.mjs";
import { INFRA_PER_CALL, PRICE_VERSION, costOf, meterItem, recordUse } from "../src/meter.mjs";

const MODEL = "qwen.qwen3-next-80b-a3b";
const unwrap = (v) => ("S" in v ? v.S : "N" in v ? Number(v.N) : Object.fromEntries(Object.entries(v.M).map(([k, x]) => [k, unwrap(x)])));
const plain = (item) => Object.fromEntries(Object.entries(item).map(([k, v]) => [k, unwrap(v)]));

function fake(answer) {
  const calls = [];
  return { calls, send: async (cmd) => (calls.push(cmd.input), answer(cmd.input, calls.length)) };
}
const bedrock = (usage = { inputTokens: 70_000, outputTokens: 150 }) =>
  fake(() => ({ output: { message: { content: [{ text: "neon1 can help with that." }] } }, usage, stopReason: "end_turn" }));
const event = (body) => ({
  rawPath: "/chat/api/chat",
  requestContext: { requestId: "req-1", http: { method: "POST", sourceIp: "203.0.113.9" } },
  headers: { "content-type": "application/json", "cloudfront-viewer-address": "198.51.100.7:51234" },
  body: JSON.stringify(body),
});
const ask = { messages: [{ role: "user", content: "How does it work?" }] };

test("cost rounds each part up from Bedrock's list price, plus the infrastructure share", () => {
  // 70,000 input tokens at $0.14 per million and 150 output at $1.20 per million
  assert.deepEqual(costOf(MODEL, 70_000, 150), { bedrock: 9_800 + 180, infra: INFRA_PER_CALL, total: 9_800 + 180 + INFRA_PER_CALL });
  assert.equal(costOf("some.other-model", 1, 1), null);
});

test("a meter line has the ledger's item shape, moves no balance, and names no visitor", () => {
  const item = plain(meterItem({ id: "req-1", model: MODEL, usage: { inputTokens: 70_000, outputTokens: 150 }, at: new Date("2026-12-22T22:00:00Z") }));
  assert.equal(item.pk, "CREDITS#neo");
  assert.equal(item.sk, "E#meter:req-1");
  assert.equal(item.gsi1pk, "CMONTH#2026-12");
  assert.equal(item.gsi1sk, "2026-12-22T22:00:00.000Z#meter:req-1");
  assert.deepEqual([item.id, item.sub, item.kind, item.micro, item.month], ["meter:req-1", "neo", "meter", 0, "2026-12"]);
  assert.deepEqual(item.ref, { feature: "neo", gen: "req-1", model: MODEL, inputTokens: 70_000, outputTokens: 150, bedrock: 9_980, infra: INFRA_PER_CALL, cost: 10_005, priceVersion: PRICE_VERSION });
  assert.equal(JSON.stringify(item).match(/203\.0\.113|198\.51\.100/), null);
});

test("an unpriced model is still metered in tokens, and a reply with no token counts writes nothing", () => {
  const unpriced = plain(meterItem({ id: "x", model: "some.other-model", usage: { inputTokens: 5, outputTokens: 2 } }));
  assert.equal(unpriced.ref.cost, undefined);
  assert.equal(unpriced.ref.inputTokens, 5);
  assert.equal(meterItem({ id: "x", model: MODEL, usage: {} }), null);
  assert.equal(meterItem({ id: "x", model: MODEL, usage: undefined }), null);
});

test("recording is once per question, and off without a table", async () => {
  const ledger = fake(() => ({}));
  assert.equal(await recordUse(ledger, "", { id: "a", model: MODEL, usage: { inputTokens: 1 } }), false);
  assert.equal(ledger.calls.length, 0);
  assert.equal(await recordUse(ledger, "credits", { id: "a", model: MODEL, usage: { inputTokens: 1 } }), true);
  assert.equal(ledger.calls[0].ConditionExpression, "attribute_not_exists(pk)");
  const dup = fake(() => { throw Object.assign(new Error("exists"), { name: "ConditionalCheckFailedException" }); });
  assert.equal(await recordUse(dup, "credits", { id: "a", model: MODEL, usage: { inputTokens: 1 } }), false);
});

test("an answered question is metered into the configured table, once, with the request's id", async () => {
  process.env.CREDITS_TABLE = "neon1-credits-test";
  try {
    const dynamo = fake(() => ({}));
    const res = await handler(event(ask), { dynamo, bedrock: bedrock() });
    assert.equal(res.statusCode, 200);
    const writes = dynamo.calls.filter((c) => c.TableName === "neon1-credits-test");
    assert.equal(writes.length, 1);
    assert.equal(writes[0].Item.sk.S, "E#meter:req-1");
    assert.equal(writes[0].Item.micro.N, "0");
  } finally {
    delete process.env.CREDITS_TABLE;
  }
});

test("without CREDITS_TABLE the handler writes only its counters", async () => {
  const dynamo = fake(() => ({}));
  await handler(event(ask), { dynamo, bedrock: bedrock() });
  assert.equal(dynamo.calls.length, 4);
  assert.ok(dynamo.calls.every((c) => c.Item === undefined));
});

test("a failing ledger never costs the visitor the answer", async () => {
  process.env.CREDITS_TABLE = "neon1-credits-test";
  try {
    const dynamo = fake((input) => { if (input.TableName === "neon1-credits-test") throw Object.assign(new Error("down"), { name: "ResourceNotFoundException" }); return {}; });
    const res = await handler(event(ask), { dynamo, bedrock: bedrock() });
    assert.equal(res.statusCode, 200);
    assert.equal(JSON.parse(res.body).reply, "neon1 can help with that.");
  } finally {
    delete process.env.CREDITS_TABLE;
  }
});
