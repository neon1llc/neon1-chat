// app/test/human.test.mjs - The bot check: passes, Turnstile's answer, and the unchecked allowance.

import { test } from "node:test";
import assert from "node:assert/strict";
process.env.EDGE_CHECK = "off";
process.env.HASH_SALT = "salt";
const { handler } = await import("../src/handler.mjs");
const { PASS_SECONDS, humanConfig, issuePass, validPass, verifyToken } = await import("../src/human.mjs");

const keys = { secret: "real-secret", siteKey: "0xSITE", hosts: ["neon1.tech"] };
const answers = (body, ok = true) => async () => ({ ok, json: async () => body });

test("off unless both keys are set", () => {
  assert.equal(humanConfig({ TURNSTILE_SECRET: "s" }), null);
  assert.equal(humanConfig({ TURNSTILE_SITE_KEY: "k" }), null);
  assert.deepEqual(humanConfig({ TURNSTILE_SECRET: "s", TURNSTILE_SITE_KEY: "k" }).hosts, ["neon1.tech", "www.neon1.tech"]);
});

test("a pass holds for its network and its hour only", () => {
  const now = Date.UTC(2026, 11, 26);
  const pass = issuePass("198.51.100.7", now);
  assert.ok(validPass(pass, "198.51.100.7", now + 1000));
  assert.ok(!validPass(pass, "198.51.100.8", now));
  assert.ok(!validPass(pass, "198.51.100.7", now + PASS_SECONDS * 1000));
  assert.ok(!validPass(pass.replace(/.$/, (c) => (c === "0" ? "1" : "0")), "198.51.100.7", now));
  for (const bad of [undefined, 1, "", "x.y"]) assert.ok(!validPass(bad, "198.51.100.7", now));
});

test("a token counts only when Cloudflare accepts it for this site and this use", async () => {
  const good = { success: true, hostname: "neon1.tech", action: "neo" };
  assert.ok(await verifyToken("t", "ip", keys, { fetch: answers(good) }));
  for (const out of [{ success: false }, { ...good, hostname: "evil.example" }, { ...good, action: "signup" }]) {
    assert.ok(!(await verifyToken("t", "ip", keys, { fetch: answers(out) })));
  }
  assert.ok(!(await verifyToken("t", "ip", keys, { fetch: answers(good, false) })));
  assert.ok(!(await verifyToken("t", "ip", keys, { fetch: async () => { throw new Error("down"); } })));
  assert.ok(!(await verifyToken("", "ip", keys, { fetch: answers(good) })));
  assert.ok(!(await verifyToken("x".repeat(2049), "ip", keys, { fetch: answers(good) })));
});

// The handler, with DynamoDB's counters faked: `full` names the counter that is used up
const run = async (body, { full = "", success = true } = {}) => {
  const counted = [];
  let asked = 0;
  const dynamo = {
    send: async (cmd) => {
      const pk = cmd.input.Key.pk.S;
      counted.push(pk.split("#")[0]);
      if (full && pk.startsWith(full)) throw Object.assign(new Error("full"), { name: "ConditionalCheckFailedException" });
      return { Attributes: {} };
    },
  };
  const bedrock = { send: async () => ({ output: { message: { content: [{ text: "Hello." }] } }, stopReason: "end_turn" }) };
  const fetch = async () => (asked++, { ok: true, json: async () => ({ success }) });
  const res = await handler(
    { rawPath: "/chat/api/chat", requestContext: { http: { method: "POST" } }, headers: { "content-type": "application/json", "cloudfront-viewer-address": "198.51.100.7:1" }, body: JSON.stringify({ messages: [{ role: "user", content: "Hi" }], ...body }) },
    { dynamo, bedrock, fetch },
  );
  return { status: res.statusCode, headers: res.headers, out: JSON.parse(res.body), counted, asked };
};

test("the handler: a token earns a pass, a pass skips Cloudflare, and unchecked questions have their own allowance", async (t) => {
  Object.assign(process.env, { TABLE_NAME: "t", TURNSTILE_SECRET: "1x0000000000000000000000000000000AA", TURNSTILE_SITE_KEY: "1x00000000000000000000BB" });
  t.after(() => { delete process.env.TURNSTILE_SECRET; delete process.env.TURNSTILE_SITE_KEY; });

  const first = await run({ check: "token" });
  assert.equal(first.status, 200);
  assert.ok(first.out.pass && !first.out.unchecked);
  assert.ok(!first.counted.includes("anon"));

  const second = await run({ pass: first.out.pass });
  assert.equal(second.asked, 0);
  assert.ok(!second.counted.includes("anon"));

  const without = await run({});
  assert.equal(without.status, 200);
  assert.equal(without.out.unchecked, true);
  assert.ok(without.counted.includes("anon"));

  const spent = await run({ check: "bad" }, { full: "anon", success: false });
  assert.equal(spent.status, 429);
  assert.equal(spent.out.code, "unchecked");
  // The window rests its button for as long as this header says, which would stop the visitor sending it again
  assert.equal(spent.headers["retry-after"], undefined);
  assert.match(spent.out.error, /hello@neon1\.tech/);
  assert.ok(!spent.counted.includes("day"), "a refused question doesn't use the day's cap");

  const health = await handler({ rawPath: "/chat/api/health", requestContext: { http: { method: "GET" } }, headers: {} });
  assert.equal(JSON.parse(health.body).check, "1x00000000000000000000BB");
});

test("with the check off, nothing changes", async () => {
  process.env.TABLE_NAME = "t";
  const { status, out, counted, asked } = await run({});
  assert.equal(status, 200);
  assert.deepEqual(Object.keys(out), ["reply", "sig"]);
  assert.ok(!counted.includes("anon"));
  assert.equal(asked, 0);
});
