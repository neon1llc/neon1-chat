// app/test/limits.test.mjs - Escalating cooldowns, repeats, misuse strikes, and IPv6 grouping,
// against an in-memory table that behaves like DynamoDB for the few UpdateItem shapes limits.mjs uses.

import { test } from "node:test";
import assert from "node:assert/strict";
import { allow, misuse, network, repeated, LADDER, FORGIVE, PUSHES } from "../src/limits.mjs";

// ---- An in-memory table for the three UpdateItem shapes ----

function table() {
  const items = new Map();
  const send = async (cmd) => {
    const i = cmd.input;
    const pk = i.Key.pk.S;
    const item = items.get(pk) ?? {};
    const v = i.ExpressionAttributeValues;
    if (i.UpdateExpression.startsWith("SET #ttl")) {
      items.set(pk, { ...item, pk: { S: pk }, ttl: item.ttl ?? v[":ttl"] });
      return { Attributes: structuredClone(items.get(pk)) };
    }
    if (i.UpdateExpression.startsWith("ADD n")) {
      const n = Number(item.n?.N ?? 0);
      if (i.ConditionExpression && n >= Number(v[":max"].N)) throw Object.assign(new Error("cap"), { name: "ConditionalCheckFailedException" });
      items.set(pk, { ...item, n: { N: String(n + 1) }, ttl: item.ttl ?? v[":ttl"] });
      return { Attributes: { n: { N: String(n + 1) } } };
    }
    items.set(pk, { ...item, level: v[":level"], until: v[":until"], last: v[":now"], ttl: v[":ttl"], why: v[":why"] });
    return {};
  };
  return { items, send };
}

const IP = "198.51.100.20";
const caps = { table: "t", perMinute: 6, perHour: 60, perDay: 500 };
// One visitor and fixed caps; at and ask pin the clock and question per call
const at = (iso) => new Date(iso);
const ask = (client, now, question = "What does a first project look like?", ip = IP) => allow(ip, { ...caps, client, now, again: repeated([{ role: "user", content: question }]) });

// Different questions, as a visitor would ask
const q = (i) => `Tell me about service number ${i} please`;

test("a burst earns 2 minutes, then 10, then an hour, then a day", async () => {
  const db = table();
  let now = at("2026-11-09T10:00:00Z");
  const expected = LADDER;
  for (const [round, wait] of expected.entries()) {
    // Fill this minute's allowance, then one more trips the cap
    for (let i = 0; i < caps.perMinute; i++) assert.equal(await ask(db, now, q(`${round}-${i}`)), null, `round ${round} question ${i}`);
    const out = await ask(db, now, q(`${round}-x`));
    assert.deepEqual([out.blocked, out.reason, out.level, out.retry], ["cooldown", "burst", round + 1, wait]);
    // Waiting it out (a few seconds past the end) clears the way, in a fresh minute
    now = new Date(now.getTime() + (wait + 61) * 1000);
  }
});

test("a message during a cooldown isn't answered, and pushing on through it is another strike", async () => {
  const db = table();
  const now = at("2026-11-09T10:00:00Z");
  for (let i = 0; i < caps.perMinute; i++) await ask(db, now, q(i));
  assert.equal((await ask(db, now, q("x"))).retry, LADDER[0]);

  const later = new Date(now.getTime() + 30 * 1000);
  for (let i = 1; i < PUSHES; i++) {
    const out = await ask(db, later, q(`push-${i}`));
    assert.deepEqual([out.blocked, out.waiting, out.reason, out.retry], ["cooldown", true, "burst", LADDER[0] - 30]);
  }
  const pushed = await ask(db, later, q("push-last"));
  assert.deepEqual([pushed.reason, pushed.level, pushed.retry], ["pushing", 2, LADDER[1]]);
});

test("strikes are forgiven after a quiet day", async () => {
  const db = table();
  let now = at("2026-11-09T10:00:00Z");
  for (let i = 0; i < caps.perMinute; i++) await ask(db, now, q(i));
  assert.equal((await ask(db, now, q("x"))).level, 1);

  now = new Date(now.getTime() + (FORGIVE + 60) * 1000);
  for (let i = 0; i < caps.perMinute; i++) await ask(db, now, q(`next-${i}`));
  assert.equal((await ask(db, now, q("next-x"))).level, 1);
});

// A conversation in which each question but the last was answered
const talk = (...asked) => asked.flatMap((content, i) => [...(i ? [{ role: "assistant", content: "An answer." }] : []), { role: "user", content }]);

test("the same question a third time in one conversation is a strike; short replies like thanks never are", async () => {
  const db = table();
  const now = at("2026-11-09T10:00:00Z");
  const same = "How much does a website cost with neon1?";
  assert.equal(repeated(talk(same)), false);
  assert.equal(repeated(talk(same, "  how much does a WEBSITE cost with neon1  ")), false);
  assert.equal(repeated(talk(same, "And how long does it take?", same.toUpperCase(), same)), true);
  assert.equal(repeated(talk("ok thanks", "ok thanks", "ok thanks", "ok thanks")), false);
  const out = await allow(IP, { ...caps, client: db, now, again: true });
  assert.deepEqual([out.blocked, out.reason], ["cooldown", "repeat"]);
});

test("people on one network who pick the same suggested question are never told they repeated it", async () => {
  const db = table();
  const now = at("2026-11-09T10:00:00Z");
  for (let i = 0; i < caps.perMinute; i++) assert.equal(await ask(db, now, "What does neon1 do?"), null, `person ${i + 1}`);
});

test("the site's daily cap is not anyone's strike", async () => {
  const db = table();
  const now = at("2026-11-09T23:00:00Z");
  const out = await allow(IP, { ...caps, perDay: 1, client: db, now }).then(() => allow("203.0.113.5", { ...caps, perDay: 1, client: db, now }));
  assert.deepEqual([out.blocked, out.retry], ["daily", 3600]);
  assert.ok(![...db.items.keys()].some((k) => k.startsWith("pen#") && db.items.get(k).until));
});

test("15 questions per visitor per hour and 60 questions per site per day are enforced", async () => {
  const hourly = table();
  const settings = { table: "t", perMinute: 6, perHour: 15, perDay: 60, client: hourly };
  const start = at("2026-11-09T10:00:00Z");
  for (let i = 0; i < 15; i++) {
    const now = new Date(start.getTime() + Math.floor(i / 5) * 60_000);
    assert.equal(await allow(IP, { ...settings, now, question: q(`hour-${i}`) }), null);
  }
  const hourlyBlock = await allow(IP, { ...settings, now: new Date(start.getTime() + 3 * 60_000), question: q("hour-16") });
  assert.deepEqual([hourlyBlock.blocked, hourlyBlock.reason], ["cooldown", "hourly"]);

  const daily = table();
  for (let i = 0; i < 60; i++) {
    const ip = `198.51.${Math.floor(i / 250)}.${(i % 250) + 1}`;
    const out = await allow(ip, { ...settings, client: daily, now: start, question: q(`day-${i}`) });
    assert.equal(out, null, `site question ${i + 1}`);
  }
  const dailyBlock = await allow("203.0.113.8", { ...settings, client: daily, now: start, question: q("day-61") });
  assert.deepEqual([dailyBlock.blocked, dailyBlock.retry], ["daily", 50_400]);
});

test("one network gets its share of the day, without a strike, and the rest of the site still asks", async () => {
  const db = table();
  const settings = { table: "t", perMinute: 6, perHour: 15, perDay: 60, perDayEach: 25, client: db };
  const start = at("2026-11-09T02:00:00Z");
  // 25 questions over three hours, inside the minute and hour caps
  for (let i = 0; i < 25; i++) {
    const now = new Date(start.getTime() + Math.floor(i / 10) * 3_600_000 + (i % 10) * 20_000);
    assert.equal(await allow(IP, { ...settings, now }), null, `question ${i + 1}`);
  }
  const later = at("2026-11-09T06:00:00Z");
  const out = await allow(IP, { ...settings, now: later });
  assert.deepEqual([out.blocked, out.reason, out.waiting, out.retry], ["cooldown", "day", true, 18 * 3600]);
  assert.ok(![...db.items.keys()].some((k) => k.startsWith("pen#") && db.items.get(k).until), "no strike");
  // The refused question spent none of the site's day, another network asks, and the first asks again tomorrow
  assert.equal(db.items.get("day#2026-11-09").n.N, "25");
  assert.equal(await allow("203.0.113.5", { ...settings, now: later }), null);
  assert.equal(await allow(IP, { ...settings, now: at("2026-11-10T00:00:05Z") }), null);
});

test("one network gets only part of the unchecked questions, so another can still ask without the check", async () => {
  const db = table();
  const settings = { table: "t", perMinute: 6, perHour: 15, perDay: 60, perDayEach: 25, perDayUnchecked: 15, perDayUncheckedEach: 10, human: async () => false, client: db };
  const ask = (ip, i) => allow(ip, { ...settings, now: new Date(at("2026-11-09T02:00:00Z").getTime() + i * 20_000) });
  for (let i = 0; i < 10; i++) assert.equal(await ask(IP, i), null, `question ${i + 1}`);
  const out = await ask(IP, 10);
  assert.deepEqual([out.blocked, out.share], ["unchecked", true]);
  // The refused one took nothing from the shared allowance: five are left for others, then it ends
  for (let i = 0; i < 5; i++) assert.equal(await ask("203.0.113.5", i), null);
  assert.equal((await ask("203.0.113.5", 6)).blocked, "unchecked");
});

test("every third flagged message in an hour starts a cooldown from the next message", async () => {
  const db = table();
  const now = at("2026-11-09T10:00:00Z");
  assert.equal(await misuse(IP, { table: "t", client: db, now }), null);
  assert.equal(await misuse(IP, { table: "t", client: db, now }), null);
  assert.deepEqual(await misuse(IP, { table: "t", client: db, now }), { level: 1, retry: LADDER[0] });
  const next = await ask(db, now, q("after"));
  assert.deepEqual([next.blocked, next.reason, next.waiting], ["cooldown", "misuse", true]);
});

test("one IPv6 /64 is one visitor, and IPv4 addresses stay whole", async () => {
  assert.equal(network("2001:db8:aa:bb:1:2:3:4"), "2001:db8:aa:bb::/64");
  assert.equal(network("2001:0db8:00aa:00bb::9"), "2001:db8:aa:bb::/64");
  assert.equal(network("2001:db8::1"), "2001:db8:0:0::/64");
  assert.equal(network("198.51.100.7"), "198.51.100.7");

  // Rotating addresses inside one /64 doesn't reset the burst count
  const db = table();
  const now = at("2026-11-09T10:00:00Z");
  for (let i = 0; i < caps.perMinute; i++) assert.equal(await ask(db, now, q(i), `2001:db8:aa:bb::${i + 1}`), null);
  assert.equal((await ask(db, now, q("x"), "2001:db8:aa:bb::99")).blocked, "cooldown");
  assert.ok(![...db.items.keys()].some((k) => k.includes("2001") || k.includes("198.51")));
});

test("daily limits accept exactly the cap and reset at the UTC year boundary", async () => {
  const db = table();
  const settings = { table: "t", perMinute: 6, perHour: 60, perDay: 1, client: db };
  const lastSecond = at("2026-12-31T23:59:59.999Z");
  assert.equal(await allow(IP, { ...settings, now: lastSecond }), null);
  const atLimit = await allow(IP, { ...settings, now: lastSecond });
  assert.deepEqual([atLimit.blocked, atLimit.retry], ["daily", 1]);
  assert.equal(await allow(IP, { ...settings, now: at("2027-01-01T00:00:00Z") }), null);
  assert.equal(db.items.get("day#2026-12-31").n.N, "1");
  assert.equal(db.items.get("day#2027-01-01").n.N, "1");
});

test("daily limits use the UTC day across a daylight saving jump", async () => {
  const db = table();
  const settings = { table: "t", perMinute: 6, perHour: 60, perDay: 1, client: db };
  assert.equal(await allow(IP, { ...settings, now: at("2026-03-08T06:59:59Z") }), null);
  const atLimit = await allow(IP, { ...settings, now: at("2026-03-08T07:00:00Z") });
  assert.deepEqual([atLimit.blocked, atLimit.retry], ["daily", 17 * 3600]);
});

test("zero and negative caps block immediately, while a large cap accepts the request", async () => {
  for (const perMinute of [0, -1]) {
    const out = await allow(IP, { table: "t", perMinute, perHour: 60, perDay: 500, client: table(), now: at("2026-11-09T10:00:00Z") });
    assert.deepEqual([out.blocked, out.reason], ["cooldown", "burst"]);
  }
  assert.equal(await allow(IP, { table: "t", perMinute: 1_000_000_000, perHour: 1_000_000_000, perDay: 1_000_000_000, client: table(), now: at("2026-11-09T10:00:00Z") }), null);
});
