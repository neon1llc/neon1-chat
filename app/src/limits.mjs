// app/src/limits.mjs - Per-visitor and daily caps, and escalating cooldowns, counted in DynamoDB.
//
// Counters are keyed by a salted hash of the visitor's network (an IPv4 address, or an IPv6 /64,
// since one home or phone gets a whole /64) and the time window, so the table never holds an
// address, and every item expires on its own.
//
// A visitor who trips a cap gets a cooldown, and each strike within a day earns a longer one:
// 2 minutes, then 10, then an hour, then a day. Messages sent while cooling down are not answered,
// and pushing on through one (three tries) counts as another strike. Strikes are forgiven after a
// quiet day. Asking the same question over and over, or repeatedly trying to misuse Neo (as the
// model flags it), earns strikes the same way.

import { createHash } from "node:crypto";
import { isIPv6 } from "node:net";
import { DynamoDBClient, UpdateItemCommand } from "@aws-sdk/client-dynamodb";

let defaultClient;

// One retry at most, with short socket timeouts: the handler's deadline covers the whole request,
// and a counter that can't be written means the request is refused, never let through
// (without throwOnRequestTimeout the SDK only logs a slow call, and one that hangs uses up the whole deadline)
const CLIENT = { maxAttempts: 2, requestHandler: { connectionTimeout: 1000, requestTimeout: 3000, throwOnRequestTimeout: true } };

// ---- Policy ----

// Cooldown for the 1st, 2nd, 3rd, and every later strike, in seconds
export const LADDER = [120, 600, 3600, 86400];
// A strike is forgotten when a day passes without another one
export const FORGIVE = 86400;
// Tries during a cooldown before it counts as another strike (the window holds the send button,
// so only a reload or a script gets this far)
export const PUSHES = 3;
// The same question this many times in one conversation is a strike
const REPEATS = 3;
// Shorter messages ("thanks", "ok", "yes") are left out of the repeat check, since people say them often
const REPEAT_MIN = 15;
// Flagged messages (attempts to change Neo's rules, abuse, persistent off-topic) per hour per strike
const MISUSE = 3;

// ---- Keys ----

// The network a visitor speaks from: an IPv4 address, or the first 64 bits of an IPv6 one
export function network(ip) {
  if (!isIPv6(ip)) return ip;
  const [head, tail = ""] = ip.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const full = ip.includes("::") ? [...left, ...Array(8 - left.length - right.length).fill("0"), ...right] : left;
  return `${full.slice(0, 4).map((h) => h.toLowerCase().replace(/^0+(?=.)/, "")).join(":")}::/64`;
}

const hash = (text) => createHash("sha256").update(text).digest("hex").slice(0, 16);

// A short, one-way key per visitor and time window: "16" is the minute, "13" the hour, "10" the day
export function visitorKey(ip, now = new Date(), salt = process.env.HASH_SALT ?? "", width = 13) {
  return `ip#${hash(`${salt}|${network(ip)}|${now.toISOString().slice(0, 10)}`)}#${now.toISOString().slice(0, width)}`;
}

// A visitor's strike record; not dated, so a cooldown and its strikes carry across midnight
const penaltyKey = (ip, salt = process.env.HASH_SALT ?? "") => `pen#${hash(`${salt}|penalty|${network(ip)}`)}`;

// The question's words alone, so spacing, capitals, and punctuation don't make it a new one
const wording = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/**
 * Whether this conversation already answered the newest question REPEATS - 1 times. Read from the conversation
 * itself, which holds answered turns only: counted by network, a question several people on one connection
 * picked from the window's own suggestions read as one person repeating it.
 */
export function repeated(messages) {
  const [newest, ...before] = messages.filter((m) => m.role === "user").map((m) => wording(m.content)).reverse();
  return newest.length >= REPEAT_MIN && before.filter((t) => t === newest).length >= REPEATS - 1;
}

const misuseKey = (ip, now, salt = process.env.HASH_SALT ?? "") => `mis#${hash(`${salt}|misuse|${network(ip)}`)}#${now.toISOString().slice(0, 13)}`;

// ---- Store operations ----

// Add one to a counter unless it has reached max; returns false when it has. Any other
// failure is thrown, so the caller refuses the request rather than skipping the cap
async function bump(client, table, pk, max, ttl, signal) {
  try {
    await client.send(
      new UpdateItemCommand({
        TableName: table,
        Key: { pk: { S: pk } },
        UpdateExpression: "ADD n :one SET #ttl = if_not_exists(#ttl, :ttl)",
        ConditionExpression: "attribute_not_exists(n) OR n < :max",
        ExpressionAttributeNames: { "#ttl": "ttl" },
        ExpressionAttributeValues: { ":one": { N: "1" }, ":max": { N: String(max) }, ":ttl": { N: String(ttl) } },
      }),
      { abortSignal: signal },
    );
    return true;
  } catch (err) {
    if (err.name === "ConditionalCheckFailedException") return false;
    throw err;
  }
}

/**
 * Give the day's count back one question, for a model call that failed before anything was billed. Without this a short
 * outage at the model spends the whole site's day on answers nobody got. Best effort: a count that can't be given back stays spent.
 * The visitor's own minute and hour counts are kept, so failures can't be used to ask without limit.
 */
export async function unspend({ table, client, signal, now = new Date() }) {
  client ??= defaultClient ??= new DynamoDBClient(CLIENT);
  try {
    await client.send(
      new UpdateItemCommand({
        TableName: table,
        Key: { pk: { S: `day#${now.toISOString().slice(0, 10)}` } },
        UpdateExpression: "ADD n :back",
        // Never below zero: just after midnight the count being given back belongs to yesterday
        ConditionExpression: "n > :zero",
        ExpressionAttributeValues: { ":back": { N: "-1" }, ":zero": { N: "0" } },
      }),
      { abortSignal: signal },
    );
    return true;
  } catch (err) {
    if (err.name === "ConditionalCheckFailedException") return false;
    throw err;
  }
}

// Add to a counter with no ceiling and return its new value
async function count(client, table, pk, ttl, signal) {
  const res = await client.send(
    new UpdateItemCommand({
      TableName: table,
      Key: { pk: { S: pk } },
      UpdateExpression: "ADD n :one SET #ttl = if_not_exists(#ttl, :ttl)",
      ExpressionAttributeNames: { "#ttl": "ttl" },
      ExpressionAttributeValues: { ":one": { N: "1" }, ":ttl": { N: String(ttl) } },
      ReturnValues: "UPDATED_NEW",
    }),
    { abortSignal: signal },
  );
  return Number(res?.Attributes?.n?.N ?? 1);
}

// The visitor's strike record, or an empty one. Read with an UpdateItem that changes nothing on an
// existing record (and leaves a short-lived empty one otherwise), since the function's permissions
// boundary allows UpdateItem on the table and nothing else; UpdateItem reads are always consistent
async function readPenalty(client, table, pk, signal, epoch = Math.floor(Date.now() / 1000)) {
  const res = await client.send(
    new UpdateItemCommand({
      TableName: table,
      Key: { pk: { S: pk } },
      UpdateExpression: "SET #ttl = if_not_exists(#ttl, :ttl)",
      ExpressionAttributeNames: { "#ttl": "ttl" },
      ExpressionAttributeValues: { ":ttl": { N: String(epoch + FORGIVE) } },
      ReturnValues: "ALL_NEW",
    }),
    { abortSignal: signal },
  );
  const item = res?.Attributes;
  const n = (k) => Number(item?.[k]?.N ?? 0);
  return { level: n("level"), until: n("until"), last: n("last"), why: item?.why?.S ?? "burst" };
}

/**
 * Record a strike and start its cooldown. Strikes within a day of the last one climb the ladder;
 * after a quiet day the ladder starts over. Returns the cooldown: { level, retry } in seconds.
 */
async function strike(client, table, pk, prior, epoch, signal, why) {
  const level = prior.last && epoch - prior.last < FORGIVE ? prior.level + 1 : 1;
  const retry = LADDER[Math.min(level, LADDER.length) - 1];
  await client.send(
    new UpdateItemCommand({
      TableName: table,
      Key: { pk: { S: pk } },
      UpdateExpression: "SET #level = :level, #until = :until, #last = :now, #ttl = :ttl, why = :why",
      ExpressionAttributeNames: { "#level": "level", "#until": "until", "#last": "last", "#ttl": "ttl" },
      ExpressionAttributeValues: {
        ":level": { N: String(level) },
        ":until": { N: String(epoch + retry) },
        ":now": { N: String(epoch) },
        ":why": { S: why },
        ":ttl": { N: String(epoch + retry + FORGIVE) },
      },
    }),
    { abortSignal: signal },
  );
  return { level, retry };
}

// ---- The checks ----

/**
 * Whether this visitor may ask now. Returns null when the question may go to the model, or
 * { blocked, retry, level, reason, waiting } where blocked is "cooldown" (retry seconds left; reason
 * says what earned it, and waiting is true when the strike came earlier rather than with this message)
 * (reason "day" is this network's own share of the day, a wait with no strike), or "daily" (the whole site's cap), or "unchecked" (the allowance for questions without the bot check).
 *
 * The writes are separate, not one transaction: a later refusal still spends the earlier counts,
 * which errs on the strict side.
 */
export async function allow(ip, { table, perMinute, perHour, perDay, perDayEach, perDayUnchecked, perDayUncheckedEach, again, human, client, signal, now = new Date() }) {
  client ??= defaultClient ??= new DynamoDBClient(CLIENT);
  const epoch = Math.floor(now.getTime() / 1000);
  const pen = penaltyKey(ip);
  const prior = await readPenalty(client, table, pen, signal, epoch);
  const cool = (reason) => async () => ({ blocked: "cooldown", reason, ...(await strike(client, table, pen, prior, epoch, signal, reason)) });

  // Still cooling down: no answer, and pushing on through it is a strike of its own
  if (prior.until > epoch) {
    // Counted per cooldown (keyed by its end), so each new cooldown starts with no tries
    const tries = await count(client, table, `${pen}#push#${prior.until}`, prior.until + 60, signal);
    if (tries >= PUSHES) return cool("pushing")();
    return { blocked: "cooldown", reason: prior.why, waiting: true, level: prior.level, retry: prior.until - epoch };
  }

  // The same words again and again in one conversation
  if (again) return cool("repeat")();

  // A burst limit per minute keeps one visitor from flooding, and a generous hourly ceiling stops scripts
  if (!(await bump(client, table, visitorKey(ip, now, undefined, 16), perMinute, epoch + 300, signal))) return cool("burst")();
  if (!(await bump(client, table, visitorKey(ip, now), perHour, epoch + 2 * 3600, signal))) return cool("hourly")();

  // One network's share of the day, so a single visitor can't use up the whole site's. Not a strike: asking a lot
  // over a day isn't abuse. The wait runs to midnight, in the words of a cooldown the window already knows
  if (perDayEach && !(await bump(client, table, visitorKey(ip, now, undefined, 10), perDayEach, epoch + 2 * 86400, signal))) {
    return { blocked: "cooldown", reason: "day", waiting: true, level: prior.level, retry: 86400 - (epoch % 86400) };
  }

  // Questions that fail the bot check share a small allowance of the day's, so they can't use it up, and one network gets
  // only part of that. A checked question still goes through, so this names no wait
  if (human && !(await human())) {
    if (perDayUncheckedEach && !(await bump(client, table, `open#${visitorKey(ip, now, undefined, 10)}`, perDayUncheckedEach, epoch + 2 * 86400, signal))) {
      return { blocked: "unchecked", share: true, retry: 86400 - (epoch % 86400) };
    }
    if (!(await bump(client, table, `anon#${now.toISOString().slice(0, 10)}`, perDayUnchecked, epoch + 3 * 86400, signal))) {
      return { blocked: "unchecked", retry: 86400 - (epoch % 86400) };
    }
  }

  // The site-wide daily cap bounds spend; it's nobody's fault, so it's not a strike
  if (!(await bump(client, table, `day#${now.toISOString().slice(0, 10)}`, perDay, epoch + 3 * 86400, signal))) {
    return { blocked: "daily", retry: 86400 - (epoch % 86400) };
  }
  return null;
}

/**
 * Note a message the model flagged as misuse (trying to change Neo's rules, abuse, or off-topic
 * again and again). Every MISUSE flags in an hour is a strike; the reply already given still stands,
 * and the cooldown applies from the next message. Returns the cooldown it started, if any.
 */
export async function misuse(ip, { table, client, signal, now = new Date() }) {
  client ??= defaultClient ??= new DynamoDBClient(CLIENT);
  const epoch = Math.floor(now.getTime() / 1000);
  const flags = await count(client, table, misuseKey(ip, now), epoch + 2 * 3600, signal);
  if (flags % MISUSE !== 0) return null;
  const pen = penaltyKey(ip);
  return strike(client, table, pen, await readPenalty(client, table, pen, signal, epoch), epoch, signal, "misuse");
}
