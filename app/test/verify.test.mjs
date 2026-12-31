// app/test/verify.test.mjs - The chat with neon1-verify on: a challenge, a puzzle, and the service down.
import { test } from "node:test";
import assert from "node:assert/strict";

process.env.EDGE_CHECK = "off";
const { handler } = await import("../src/handler.mjs");

const headers = { "content-type": "application/json", "cloudfront-viewer-address": "198.51.100.7:1" };
const run = async (verify, body = {}, { full = "", verifyMs } = {}) => {
  const counted = [];
  let models = 0;
  const dynamo = { send: async (cmd) => { const pk = cmd.input.Key.pk.S; counted.push(pk.split("#")[0]); if (full && pk.startsWith(full)) throw Object.assign(new Error("full"), { name: "ConditionalCheckFailedException" }); return { Attributes: {} }; } };
  const bedrock = { send: async () => (models++, { output: { message: { content: [{ text: "Hello." }] } }, stopReason: "end_turn" }) };
  const res = await handler({ rawPath: "/chat/api/chat", requestContext: { http: { method: "POST" } }, headers, body: JSON.stringify({ messages: [{ role: "user", content: "Hi" }], ...body }) }, { dynamo, bedrock, verify, verifyMs });
  return { status: res.statusCode, headers: res.headers, out: JSON.parse(res.body), counted, models };
};
const answer = { id: "a".repeat(32), nonce: "1" };

test("health and the challenge route say the check is on", async () => {
  const get = (path, verify) => handler({ rawPath: path, requestContext: { http: { method: "GET" } }, headers }, { verify });
  const verify = async (op, input) => ({ ok: true, challenge: { op, ip: input.ip, action: input.action } });
  assert.equal(JSON.parse((await get("/chat/api/health", verify)).body).verify, true);
  assert.deepEqual(JSON.parse((await get("/chat/api/challenge", verify)).body).challenge, { op: "gate.issue", ip: "198.51.100.7", action: "neo" });
  assert.equal((await get("/chat/api/challenge")).statusCode, 404);
  const from = async (site) => (await handler({ rawPath: "/chat/api/challenge", requestContext: { http: { method: "GET" } }, headers: { ...headers, "sec-fetch-site": site } }, { verify })).statusCode;
  assert.deepEqual([await from("same-origin"), await from("cross-site"), await from("same-site")], [200, 403, 403]);
});

test("a passed check answers; a puzzle or refusal asks no model and counts no question", async () => {
  const ok = await run(async () => ({ ok: true }), { verify: { ...answer, op: "email.unblock", action: "contact" } });
  assert.equal(ok.status, 200);
  assert.equal(ok.out.unchecked, undefined);
  for (const [said, status, code] of [[{ ok: false, reason: "ask", challenge: { id: "x" } }, 409, "check_again"], [{ ok: false, reason: "email" }, 403, "refused"], [{ ok: false, reason: "too_many" }, 429, "cooldown"], [{ ok: false, reason: "busy" }, 429, "busy"], [{ ok: false, reason: "refused" }, 403, "refused"]]) {
    const r = await run(async () => said, { verify: answer });
    assert.deepEqual([r.status, r.out.code, r.models, r.counted.length], [status, code, 0, 0]);
  }
});

test("the page's answer can't choose the operation or action", async () => {
  let seen;
  await run(async (op, input) => ((seen = { op, ...input }), { ok: true }), { verify: { ...answer, op: "email.unblock", action: "contact", email: "a@b.co" } });
  assert.deepEqual([seen.op, seen.action, seen.email], ["gate.verify", "neo", undefined]);
});

// Someone who proved an email address in place of the puzzle has these, set by 1NEON
test("a browser's passes reach the check, and nothing else from its cookies", async () => {
  let seen;
  const event = { rawPath: "/chat/api/chat", requestContext: { http: { method: "POST" } }, headers, cookies: ["theme=dark", "__Host-neon1_pass=d.tag", "__Host-neon1_clear=c.tag==", "__Host-session=secret"], body: JSON.stringify({ messages: [{ role: "user", content: "Hi" }], verify: { ...answer, clearance: "forged" } }) };
  await handler(event, { verify: async (op, input) => ((seen = input), { ok: false, reason: "refused" }) });
  assert.deepEqual([seen.device, seen.clearance], ["d.tag", "c.tag=="]);
  assert.equal(JSON.stringify(seen).includes("secret"), false);
});

// Down, or no answer sent: the small unchecked allowance, as when Turnstile couldn't run
test("with the service down or no answer, only the unchecked allowance is used", async () => {
  for (const [verify, body] of [[async () => { throw new Error("down"); }, { verify: answer }], [async () => ({ ok: true }), {}], [async () => ({ ok: true, degraded: true }), { verify: answer }]]) {
    const r = await run(verify, body);
    assert.equal(r.status, 200);
    assert.equal(r.out.unchecked, true);
  }
});

test("a check that hangs is given up in time for an answer", async () => {
  const r = await run(() => new Promise(() => {}), { verify: answer }, { verifyMs: 20 });
  assert.deepEqual([r.status, r.out.unchecked, r.models], [200, true, 1]);
});

test("the log says which daily cap was reached", async (t) => {
  const lines = [];
  t.mock.method(console, "log", (line) => lines.push(line));
  const r = await run(async () => { throw new Error("down"); }, { verify: answer }, { full: "anon" });
  assert.equal(r.status, 429);
  assert.ok(lines.some((line) => line.includes('"cap_reached"')), lines.join());

  // One network's share running out is its own, so it sets off no alarm and names no wait
  lines.length = 0;
  const one = await run(async () => { throw new Error("down"); }, { verify: answer }, { full: "open" });
  assert.deepEqual([one.status, one.out.code, one.headers["retry-after"]], [429, "unchecked", undefined]);
  assert.ok(!lines.some((line) => line.includes('"cap_reached"')), lines.join());
});
