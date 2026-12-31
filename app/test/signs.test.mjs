// app/test/signs.test.mjs - Every route the deployed handler answers is counted, with nothing about the visitor in the count.

import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { SSMClient } from "@aws-sdk/client-ssm";

process.env.EDGE_CHECK = "off";
process.env.TABLE_NAME = "counters";
// Made up: the real rules are private. Every request holds the one sign, so each is written at once
process.env.REQUEST_SIGNS_PARAM = "/neon1-chat/dev/request_signs";
const RULES = JSON.stringify({ v: 1, sees: { neo: [] }, signs: [{ w: 50, is: { "user-agent": "." } }] });
const sent = [];
mock.method(DynamoDBClient.prototype, "send", async (command) => (sent.push(command.input), {}));
mock.method(SSMClient.prototype, "send", async (command) => ({ Parameter: { Value: command.input.Name === process.env.REQUEST_SIGNS_PARAM ? RULES : "" } }));
const { handler } = await import("../src/handler.mjs");
const counts = () => sent.filter((input) => input.Key?.pk.S.startsWith("SIGNS#"));

test("each route is counted, refused ones too", async (t) => {
  // A second apart, since a flood's counts are written together
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-01-01T05:00:00Z") });
  const routes = [["GET", "/chat/api/health"], ["GET", "/chat/api/challenge"], ["POST", "/chat/api/chat"], ["GET", "/chat/api/nothing"], ["DELETE", "/"]];
  for (const [i, [method, rawPath]] of routes.entries()) {
    const answer = await handler({ rawPath, headers: { "user-agent": "Someone", "cloudfront-viewer-address": "198.51.100.7:1" }, body: "{}", requestContext: { http: { method, sourceIp: "203.0.113.9" } } });
    assert.ok(answer.statusCode);
    assert.equal(counts().length, i + 1, `${method} ${rawPath}`);
    t.mock.timers.tick(1_000);
  }
  const all = JSON.stringify(counts());
  for (const detail of ["198.51.100.7", "203.0.113.9", "Someone", "/chat"]) assert.ok(!all.includes(detail), detail);
  assert.deepEqual(counts()[0].Key, { pk: { S: "SIGNS#2027-01-01T05" } });
});
