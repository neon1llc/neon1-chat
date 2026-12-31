// packages/request-signs/src/index.js - Scores each API request for signs of automation and keeps hourly totals of the scores.
//
// Count only: it never refuses or asks anything, a finished answer waits WAIT_MS for its count at most, and a fault in here
// never reaches the request. Which signs count, and for how much, is private and comes in as rules. Kept: how many requests an API had
// at each score, by hour. Never kept or logged: an address, a header, a path, or who asked.
// Plain JavaScript with nothing to install, so every API can carry the same copy.


import { createHash, randomBytes } from "node:crypto";


// Sums stay in the table 13 months, as neon1-amplify's hourly totals do
export const TOTALS_DAYS = 396;
// The longest a finished answer waits for its count
export const WAIT_MS = 100;
// Ordinary requests are counted together, so a page that polls costs few writes. A scored one is written at once, or within a
// second of the last during a flood
const PLAIN_MS = 10_000;
const SCORED_MS = 1_000;
const TOGETHER = 25;
// How soon rules that couldn't be read are read again. Short, since a copy paused between requests can lose a read to its time limit
const RETRY_MS = 5_000;
// How often one kind of fault is said
const SAY_MS = 60_000;
// The longest a read of the rules may take, whatever the API's own client allows
const READ_MS = 2_000;
// What one sender did in the last minute, for this copy of the function only
const WINDOW_MS = 60_000;
const SENDERS = 2_000;
const PATHS = 50;
const LONGEST = 512;


/** The rules as text, checked and compiled for one API. Throws on anything it doesn't know, so a slip is found by the test that reads them */
export function readRules(text, api) {
  const given = JSON.parse(text);
  if (given.v !== 1 || !Array.isArray(given.signs)) throw new Error("rules: not version 1");
  // Which headers this API's edge passes on: some always, more on a request that carries the header named first
  const sees = given.sees?.[api];
  if (!Array.isArray(sees)) throw new Error("rules: don't say what this API sees");
  const pattern = (source) => new RegExp(source, "i");
  const patterns = (tests = {}) => Object.entries(tests).map(([name, source]) => [name.toLowerCase(), pattern(source)]);
  const known = new Set(["w", "is", "not", "none", "method", "minute"]);
  const signs = given.signs.map((sign, i) => {
    if (!Number.isInteger(sign.w) || sign.w < 1 || sign.w > 100) throw new Error(`rules: sign ${i} has no weight from 1 to 100`);
    const odd = Object.keys(sign).find((key) => !known.has(key));
    if (odd) throw new Error(`rules: sign ${i} has an unknown part`);
    const minute = Object.entries(sign.minute ?? {});
    if (minute.some(([what, least]) => !["asked", "repeated", "refused"].includes(what) || !(least > 0))) throw new Error(`rules: sign ${i} counts something unknown`);
    if (!sign.is && !sign.not && !sign.none && !minute.length) throw new Error(`rules: sign ${i} would always hold`);
    return { w: sign.w, is: patterns(sign.is), not: patterns(sign.not), none: (sign.none ?? []).map((name) => name.toLowerCase()), method: sign.method && pattern(`^(${sign.method})$`), minute };
  });
  return { named: given.named ? pattern(given.named) : undefined, signs, sees };
}


/** 0 to 100, or "named" for a service that says who it is. A header the edge never passes on says
 * nothing about the caller, so only one it does pass on can be missed */
export function score(rules, { headers, method, minute }) {
  const read = (name) => (headers[name] ?? "").slice(0, LONGEST);
  if (rules.named?.test(read("user-agent"))) return "named";
  const sees = new Set(rules.sees.flatMap(([marker, names]) => (!marker || headers[marker] ? names : [])));
  let sum = 0;
  for (const sign of rules.signs) {
    const holds = (!sign.method || sign.method.test(method))
      && sign.is.every(([name, test]) => test.test(read(name)) && headers[name] !== undefined)
      && sign.not.every(([name, test]) => headers[name] !== undefined && !test.test(read(name)))
      && sign.none.every((name) => sees.has(name) && !headers[name])
      && sign.minute.every(([what, least]) => minute[what] >= least);
    if (holds) sum += sign.w;
  }
  return Math.min(100, sum);
}


/** What each sender did in the last minute, held in memory only. Sender and path are codes made with a salt that dies with this
 * copy of the function, so they mean nothing anywhere else, and each is short however long the path was */
function senders(now) {
  const salt = randomBytes(32);
  const code = (...parts) => createHash("sha256").update(salt).update(parts.join("\0")).digest("base64url").slice(0, 16);
  const seen = new Map();
  return (headers, address, what) => {
    const at = now();
    // Whoever's minute is over is forgotten. A map keeps the order things were put in, so they stand first
    for (const [id, { from }] of seen) {
      if (at - from < WINDOW_MS) break;
      seen.delete(id);
    }
    const id = code(network(address), headers["user-agent"] ?? "");
    let row = seen.get(id);
    if (!row) {
      if (seen.size >= SENDERS) seen.delete(seen.keys().next().value);
      seen.set(id, row = { from: at, asked: 0, refused: 0, paths: new Map() });
    }
    const path = code(what), repeated = (row.paths.get(path) ?? 0) + 1;
    if (row.paths.has(path) || row.paths.size < PATHS) row.paths.set(path, repeated);
    return { row, minute: { asked: ++row.asked, repeated, refused: row.refused } };
  };
}

// An IPv6 home or phone gets a whole /64, so its first half names it
function network(address) {
  if (!address.includes(":")) return address;
  const [head, tail = ""] = address.split("::");
  const front = head.split(":").filter(Boolean), back = tail.split(":").filter(Boolean);
  return [...front, ...Array(Math.max(0, 8 - front.length - back.length)).fill("0"), ...back].slice(0, 4).join(":");
}


/** Hourly sums held here until they are written. A write that fails puts its counts back for the next */
function sums({ write, now }) {
  let held = new Map(), many = 0, scored = false, plainAt = -Infinity, scoredAt = -Infinity, resumeAt = -Infinity;
  const hold = (hour, column, n) => {
    if (!held.has(hour)) held.set(hour, {});
    held.get(hour)[column] = (held.get(hour)[column] ?? 0) + n;
    many += n;
  };
  return async (column, plain) => {
    const at = now();
    hold(new Date(at).toISOString().slice(0, 13), column, 1);
    if (!plain) scored = true;
    // After a failed write nothing is tried for a while, so a table that is down never holds up request after request
    if (at < resumeAt) return;
    const last = Math.max(plainAt, scoredAt);
    if (!(scored ? at - scoredAt >= SCORED_MS : at - last >= PLAIN_MS) && many < TOGETHER) return;
    const going = held;
    if (scored) scoredAt = at; else plainAt = at;
    held = new Map(); many = 0; scored = false;
    await Promise.all([...going].map(async ([hour, counts]) => {
      try { await write(hour, counts); } catch (error) {
        resumeAt = now() + PLAIN_MS;
        // While the table can't be reached, two days of hours is all this holds
        if (held.size < 48) for (const [name, n] of Object.entries(counts)) hold(hour, name, n);
        throw error;
      }
    }));
  };
}


/**
 * One API's counter. `rules` is the rules' text, or a function that reads it. `write(hour, counts)` adds
 * to that hour's row (rowUpdate below).
 * Returns `around(handler)`: the same handler, with each web request counted. Schedules and direct calls pass straight through
 */
export function requestSigns({ api, rules, write, now = () => Date.now(), wait = WAIT_MS }) {
  let ready, triedAt = -Infinity, reading;
  const sender = senders(now), add = sums({ write, now });
  const said = new Map();
  // A fault is said once a minute, by kind only
  const say = (what, error) => {
    if (now() - (said.get(what) ?? -Infinity) < SAY_MS) return;
    said.set(what, now());
    console.warn(JSON.stringify({ level: "warn", message: `request signs: ${what}`, api, error: error?.name ?? "Error" }));
  };
  async function load() {
    if (ready) return ready;
    if (reading) return reading;
    if (now() - triedAt < RETRY_MS) return undefined;
    triedAt = now();
    let timer;
    const late = new Promise((_, fail) => { timer = setTimeout(() => fail(new Error("late")), READ_MS); });
    // One that comes after that still counts: a copy paused between requests wakes with the time already over
    const read = async () => (ready = readRules(typeof rules === "function" ? await rules() : rules, api));
    reading = Promise.race([read(), late])
      .catch((error) => { say("rules not readable", error); return undefined; })
      .finally(() => { clearTimeout(timer); reading = undefined; });
    return reading;
  }

  function start(event) {
    const headers = Object.fromEntries(Object.entries(event.headers ?? {}).map(([name, value]) => [name.toLowerCase(), String(value ?? "")]));
    const { method, sourceIp = "" } = event.requestContext.http;
    const address = headers["cloudfront-viewer-address"]?.replace(/:\d+$/, "") || sourceIp;
    const { row, minute } = sender(headers, address, `${method} ${event.rawPath}`);
    const counted = (async () => {
      const found = await load();
      const result = found ? score(found, { headers, method, minute }) : "unread";
      await add(typeof result === "number" ? `s${Math.floor(result / 10) * 10}` : result, result === 0 || typeof result === "string");
    })().catch((error) => say("not counted", error));
    return { row, counted };
  }

  return {
    around: (handler) => async (event, ...rest) => {
      if (!event?.requestContext?.http) return handler(event, ...rest);
      let going;
      try { going = start(event); } catch (error) { say("not counted", error); }
      const answer = await handler(event, ...rest);
      if (going) {
        if (answer?.statusCode >= 400 && answer.statusCode < 500) going.row.refused++;
        // Usually done by now. Past the wait it goes on by itself, and finishes with the next request at the latest
        let timer;
        await Promise.race([going.counted, new Promise((done) => { timer = setTimeout(done, wait); })]);
        clearTimeout(timer);
      }
      return answer;
    },
  };
}


/** The DynamoDB UpdateItem input that adds one hour's counts to its row. `key` is the row's key, in the table's own names */
export function rowUpdate({ table, key, hour, counts }) {
  const names = Object.keys(counts);
  const ends = Math.floor(Date.parse(`${hour}:00:00Z`) / 1000) + TOTALS_DAYS * 86_400;
  return {
    TableName: table,
    Key: Object.fromEntries(Object.entries(key).map(([name, value]) => [name, { S: value }])),
    UpdateExpression: `SET #ttl = :ttl ADD ${names.map((_, i) => `#c${i} :c${i}`).join(", ")}`,
    ExpressionAttributeNames: { "#ttl": "ttl", ...Object.fromEntries(names.map((name, i) => [`#c${i}`, name])) },
    ExpressionAttributeValues: { ":ttl": { N: String(ends) }, ...Object.fromEntries(names.map((name, i) => [`:c${i}`, { N: String(counts[name]) }])) },
  };
}
