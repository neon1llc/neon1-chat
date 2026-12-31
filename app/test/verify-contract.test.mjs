// app/test/verify-contract.test.mjs - What Neo and neon1-verify agree on (contracts/neo-verify.json), checked from Neo's side.
// neon1-verify runs the same file against its own code, so neither side can change the agreement alone. "<...>" stands for a value
// neon1-verify makes up.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

process.env.EDGE_CHECK = "off";
const { handler } = await import("../src/handler.mjs");
const { asks } = JSON.parse(readFileSync(new URL("../../contracts/neo-verify.json", import.meta.url), "utf8"));

// The page's request for one ask, with neon1-verify answering from the contract
async function run({ request, response }) {
  const { op, action, ip, agent, ...answer } = request;
  const sent = [];
  const verify = async (called, input) => {
    sent.push(JSON.parse(JSON.stringify({ ...input, op: called })));
    if (response === "<throws>") throw new Error("down");
    return response;
  };
  const dynamo = { send: async () => ({ Attributes: { n: { N: "1" } } }) };
  let answered = 0;
  const bedrock = { send: async () => (answered++, { output: { message: { content: [{ text: "Hello." }] } }, stopReason: "end_turn" }) };
  const event = { requestContext: { http: { method: op === "gate.issue" ? "GET" : "POST" } }, headers: { "content-type": "application/json", "cloudfront-viewer-address": `${ip}:4711`, "user-agent": agent } };
  const reply = op === "gate.issue"
    ? await handler({ ...event, rawPath: "/chat/api/challenge" }, { verify })
    : await handler({ ...event, rawPath: "/chat/api/chat", body: JSON.stringify({ messages: [{ role: "user", content: "Hi" }], verify: answer }) }, { verify, dynamo, bedrock });
  return { sent, answered, status: reply.statusCode, says: JSON.parse(reply.body) };
}

// What Neo does with each answer: the status, whether the model ran, and what the page is told
const DOES = {
  "a challenge for the next question": [200, 0, (says) => says.challenge.id],
  "a solved question goes on": [200, 1, (says) => !says.unchecked],
  "an old challenge gets a new one": [409, 0, (says) => says.code === "check_again" && says.challenge.id],
  "a flagged network gets a puzzle, never an email step": [409, 0, (says) => says.code === "check_again" && says.challenge.puzzle],
  "the service has lost its table": [200, 1, (says) => says.unchecked],
};

for (const ask of asks) test(ask.name, async (t) => {
  t.mock.method(console, "error", () => {});
  const [status, answered, told] = DOES[ask.name];
  const r = await run(ask);
  assert.deepEqual(r.sent, [ask.request]);
  assert.deepEqual([r.status, r.answered], [status, answered]);
  assert.ok(told(r.says), JSON.stringify(r.says));
});
