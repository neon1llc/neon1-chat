// app/test/secrets.test.mjs - Keys read from Parameter Store, against a stand-in store.
import assert from "node:assert/strict";
import { test } from "node:test";
import { LOOK_AGAIN_MS, secretsFrom } from "../src/secrets.mjs";

function store(at) {
  const held = { "/k/origin_secret": ["first"], "/k/hash_salt": ["salt"], "/k/turnstile_secret": ["puzzle"] };
  const reads = [];
  const read = async (name) => {
    reads.push(name);
    const [path, version] = name.split(":");
    const values = held[path];
    return values && { Value: values[(version ?? values.length) - 1], Version: values.length, LastModifiedDate: new Date(at.now) };
  };
  return { held, reads, read };
}

test("without SECRETS_PATH the settings stand and nothing is read", async () => {
  const env = { ORIGIN_SECRET: "set" };
  const keys = secretsFrom({ env, read: () => assert.fail("read") });
  await keys.ready();
  assert.equal(await keys.again(), false);
  assert.deepEqual(env, { ORIGIN_SECRET: "set" });
});

test("keys are read once, the puzzle's only where the puzzle is on", async () => {
  const at = { now: 10 * 86_400_000 }, { read, reads } = store(at);
  const env = { SECRETS_PATH: "/k" };
  const keys = secretsFrom({ env, read, now: () => at.now });
  await Promise.all([keys.ready(), keys.ready()]);
  await keys.ready();
  assert.deepEqual(env, { SECRETS_PATH: "/k", ORIGIN_SECRET: "first", HASH_SALT: "salt" });
  assert.equal(reads.length, 2);
  const on = { SECRETS_PATH: "/k", TURNSTILE_SITE_KEY: "site" };
  await secretsFrom({ env: on, read, now: () => at.now }).ready();
  assert.equal(on.TURNSTILE_SECRET, "puzzle");
});

test("a replaced edge key is picked up after a minute, and the one before still passes", async () => {
  const at = { now: 10 * 86_400_000 }, { held, read } = store(at);
  const env = { SECRETS_PATH: "/k" };
  const keys = secretsFrom({ env, read, now: () => at.now });
  await keys.ready();
  held["/k/origin_secret"].push("second");
  assert.equal(await keys.again(), false);
  at.now += LOOK_AGAIN_MS;
  assert.equal(await keys.again(), true);
  assert.deepEqual([env.ORIGIN_SECRET, env.ORIGIN_SECRET_PREVIOUS], ["second", "first"]);
  const cold = { SECRETS_PATH: "/k" };
  await secretsFrom({ env: cold, read, now: () => at.now }).ready();
  assert.deepEqual([cold.ORIGIN_SECRET, cold.ORIGIN_SECRET_PREVIOUS], ["second", "first"]);
});

test("a failed read is tried again", async () => {
  const at = { now: 1 }, { held, read } = store(at);
  const salt = held["/k/hash_salt"];
  delete held["/k/hash_salt"];
  const env = { SECRETS_PATH: "/k" };
  const keys = secretsFrom({ env, read, now: () => at.now });
  await assert.rejects(keys.ready());
  held["/k/hash_salt"] = salt;
  await keys.ready();
  assert.equal(env.HASH_SALT, "salt");
});

test("the handler waits for the keys, checks the edge header against them, and says plainly when they can't be read", async () => {
  const { handler } = await import("../src/handler.mjs");
  const ask = (edge) => ({ requestContext: { http: { method: "GET" } }, rawPath: "/chat/api/health", headers: { "x-origin-verify": edge } });
  const at = { now: 10 * 86_400_000 }, { read } = store(at);
  const env = { SECRETS_PATH: "/k" };
  const secrets = secretsFrom({ env, read, now: () => at.now });
  const saved = process.env.ORIGIN_SECRET;
  try {
    // The handler reads the edge value from the process, where the real reader puts it
    await secrets.ready();
    process.env.ORIGIN_SECRET = env.ORIGIN_SECRET;
    assert.equal((await handler(ask("first"), { secrets })).statusCode, 200);
    assert.equal((await handler(ask("wrong"), { secrets })).statusCode, 403);
    const broken = await handler(ask("first"), { secrets: { ready: () => Promise.reject(new Error("no")), again: () => false } });
    assert.equal(broken.statusCode, 500);
    assert.match(JSON.parse(broken.body).error, /neon1 can help directly/);
  } finally {
    if (saved === undefined) delete process.env.ORIGIN_SECRET;
    else process.env.ORIGIN_SECRET = saved;
  }
});
