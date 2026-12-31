// app/src/handler.mjs - The HTTP API: a health check and one chat endpoint.
//
// The browser reaches this through neon1.tech/chat/api/*, so it is same-origin for the
// site and 1NEON and needs no CORS. Message text is never logged, and neither is a raw
// error message, since a provider's message can echo part of the question.

import { randomUUID, timingSafeEqual } from "node:crypto";
import { ping, reportIn } from "./canary.mjs";
import { MODEL_ID, reply } from "./chat.mjs";
import { loadCorpus, loadDirectives } from "./corpus.mjs";
import { BOOKING, HUMAN } from "./prompt.mjs";
import { CODES, LIMITS, check } from "./contract.mjs";
import { humanConfig, issuePass, validPass, verifyToken } from "./human.mjs";
import { readCorpus } from "./corpus.mjs";
import { allow, misuse, repeated, unspend } from "./limits.mjs";
import { recordUse } from "./meter.mjs";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { release } from "./release.mjs";
import { counted } from "./signs.mjs";
import { ownTurns, sign } from "./turns.mjs";
import { answerFields, lambdaVerifier } from "./verify.mjs";

const corpus = loadCorpus();
const directives = loadDirectives();
const identity = release(readCorpus().digest);
const defaultVerifier = process.env.VERIFY_FUNCTION ? lambdaVerifier(process.env.VERIFY_FUNCTION) : undefined;

// One deadline for the whole request (caps and model call), safely inside the function's
// 20-second timeout, so a slow dependency ends in a clear answer instead of a gateway error
export const DEADLINE_MS = 15000;

// The bot check's share of it. Past this the question goes on as an unchecked one, with time left for an answer
export const VERIFY_MS = 3000;

// Caps must be whole numbers of at least 1; a bad value fails closed, before any model call
const whole = (v, fallback) => {
  const n = Number(v ?? fallback);
  return Number.isInteger(n) && n >= 1 ? n : null;
};
const config = () => ({
  table: process.env.TABLE_NAME,
  perMinute: whole(process.env.PER_MINUTE, 6),
  perHour: whole(process.env.PER_HOUR, 15),
  perDay: whole(process.env.PER_DAY, 60),
  // Of the day's questions, how many one network may ask
  perDayEach: whole(process.env.PER_DAY_EACH, 25),
  // Of the day's questions, how many may come without the bot check, and how many of those from one network
  perDayUnchecked: whole(process.env.PER_DAY_UNCHECKED, 10),
  perDayUncheckedEach: 10,
  // Where each answered question's cost is metered, never billed; unset, nothing is written
  creditsTable: process.env.CREDITS_TABLE || null,
});

// JSON responses that are never cached; `extra` adds headers such as retry-after
const json = (statusCode, body, extra = {}) => ({
  statusCode,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...extra },
  body: JSON.stringify(body),
});

// A failure the visitor can recover from: a stable code for the window, plain words for people,
// and how long to wait before trying again
const failure = (statusCode, code, error, retry) =>
  json(statusCode, { error, code }, retry ? { "retry-after": String(retry) } : {});

// Whenever Neo can't answer (limited, out of budget, or failing), the words say how to reach a
// person now. The window renders the Markdown links (neon1-site shared/chat.js)
export const withHuman = (text) => `${text} neon1 can help directly: ${HUMAN}.`;

// Only an error's class name and HTTP status are ever logged
const logError = (event, err) =>
  console.error(JSON.stringify({ event, name: err?.name ?? "Error", status: err?.$metadata?.httpStatusCode }));

// Requests must come through CloudFront, which adds a secret header the public can't see.
// Without a configured secret everything is refused, unless local testing turns the check off.
// During a rotation ORIGIN_SECRET_PREVIOUS is accepted too, so the edge can switch to the new value
// after the function has, with no window of refusals (README, "Rotating the origin secret")
function fromEdge(headers) {
  const want = process.env.ORIGIN_SECRET;
  if (!want) return process.env.EDGE_CHECK === "off";
  const got = Buffer.from(headers["x-origin-verify"] ?? "");
  return [want, process.env.ORIGIN_SECRET_PREVIOUS].some((v) => {
    if (!v) return false;
    const exp = Buffer.from(v);
    return got.length === exp.length && timingSafeEqual(got, exp);
  });
}

// CloudFront reports the viewer as "address:port"; the port is dropped
export function viewerIp(event) {
  const raw = event.headers?.["cloudfront-viewer-address"];
  if (raw) return raw.slice(0, raw.lastIndexOf(":"));
  return event.requestContext?.http?.sourceIp ?? "unknown";
}

// The viewer's address and the browser's name, as neon1-verify takes them
const known = (event) => ({ ...(viewerIp(event) === "unknown" ? {} : { ip: viewerIp(event) }), agent: event.headers?.["user-agent"] ?? "" });

// The passes 1NEON sets when this browser proves an email address, so someone who did that in place of the
// puzzle isn't asked it again. The check reads and limits them; nothing here opens or keeps them
export function passes(event) {
  const jar = new Map((event.cookies ?? []).map((c) => [c.slice(0, c.indexOf("=")), c.slice(c.indexOf("=") + 1)]));
  const device = jar.get("__Host-neon1_pass"), clearance = jar.get("__Host-neon1_clear");
  return { ...(device && { device }), ...(clearance && { clearance }) };
}

// What the window shows for each refusal; it words the history case itself
const REFUSED = {
  [CODES.invalid]: "That message couldn't be read.",
  [CODES.question]: `Keep your question under ${LIMITS.chars.toLocaleString("en-US")} characters.`,
  [CODES.conversation]: "This conversation is too long for Neo to follow. Start a new one.",
};

// A cooldown in words, with roughly how long it lasts but never how many messages it took
export function cooldownText({ retry, reason }) {
  const wait = retry >= 20 * 3600 ? "until tomorrow" : retry >= 3000 ? `for about ${Math.round(retry / 3600)} hour${retry >= 5400 ? "s" : ""}` : `for about ${Math.max(1, Math.round(retry / 60))} minute${retry >= 90 ? "s" : ""}`;
  if (reason === "repeat") return withHuman(`That's the same question again. Neo will pause ${wait}. The earlier answer is above.`);
  if (reason === "misuse") return withHuman(`Neo is pausing this conversation ${wait}.`);
  // Volume limits count a whole network, so on shared Wi-Fi someone else may have used them up
  return withHuman(`Neo has had too many messages from your network and will rest ${wait}. On shared Wi-Fi, other people's messages count too.`);
}

let defaultLedger;

class Timeout extends Error {
  name = "Timeout";
}

/**
 * Run `work(signal)` until the request's deadline. The signal is handed to the AWS clients so
 * the SDK abandons its socket; the race is the backstop if a call ignores the signal.
 */
async function before(deadline, work) {
  const controller = new AbortController();
  let timer;
  const expired = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Timeout());
    }, Math.max(0, deadline - Date.now()));
  });
  try {
    return await Promise.race([work(controller.signal), expired]);
  } finally {
    clearTimeout(timer);
  }
}

// Every request is counted by how automated it looks, whichever route answers it
export const handler = counted(respond);

// The hourly schedule and the release check invoke the function directly with { canary: true }. An API Gateway
// event always has a requestContext, and what a visitor sends stays inside its body or query, never at this top level
async function canary(event, deps) {
  const started = Date.now();
  let out;
  try {
    await ping({ client: deps.bedrock });
    out = { canary: "ok", ms: Date.now() - started };
  } catch (err) {
    logError("canary_error", err);
    // Returned, not thrown, so Lambda doesn't run it again
    out = { canary: "failed", name: err?.name ?? "Error" };
  }
  if (event.report === true) await reportIn(out.canary !== "ok", { send: deps.fetch });
  return out;
}

async function respond(event, deps = {}) {
  if (event?.canary === true && !event.requestContext) return canary(event, deps);
  // Everything below answers with safe JSON; nothing reaches the gateway as a raw failure
  try {
    return await route(event, deps);
  } catch (err) {
    logError("handler_error", err);
    return failure(500, "error", withHuman("Neo couldn't answer. Try again in a moment."), 30);
  }
}

async function route(event, deps) {
  const method = event.requestContext?.http?.method;
  const path = event.rawPath ?? "";
  const deadline = Date.now() + (deps.deadlineMs ?? DEADLINE_MS);

  if (!fromEdge(event.headers ?? {})) return json(403, { error: "forbidden" });

  // neon1-verify, where set, takes Turnstile's place
  const verifier = deps.verify ?? defaultVerifier;
  const human = verifier ? null : humanConfig();

  // Which code and corpus are serving, so a deploy can check it shipped what it built. It makes no AWS
  // or model call, so it stays green when Bedrock is unavailable. `check` is the public Turnstile site
  // key, present only while that check is on
  if (method === "GET" && path.endsWith("/health")) return json(200, { ok: true, ...identity, ...(human && { check: human.siteKey }), ...(verifier && { verify: true }) });

  // A fresh challenge for the window to answer with its next question
  if (verifier && method === "GET" && path.endsWith("/challenge")) {
    // Another site's page can't ask on a visitor's behalf and use up their share. A browser says where a request
    // came from; one that doesn't say is let through, to the service's own limits
    const from = event.headers?.["sec-fetch-site"];
    if (from && from !== "same-origin") return json(403, { error: "forbidden" });
    const r = await before(deadline, (signal) => verifier("gate.issue", { action: "neo", ...known(event) }, signal));
    if (r.reason === "busy") return failure(429, "busy", withHuman("Neo is busy. Try again in a moment."), 2);
    return r.ok ? json(200, { challenge: r.challenge }) : failure(429, "cooldown", withHuman("Neo has had too many messages from your network. Try again later."), 3600);
  }
  if (method !== "POST" || !path.endsWith("/chat")) return json(404, { error: "not found" });

  // JSON only. Another site can send plain text from a visitor's browser without asking, but not JSON, so it can't use
  // up that visitor's messages
  if (!/^application\/json\b/i.test(event.headers?.["content-type"] ?? "")) return failure(415, CODES.invalid, REFUSED[CODES.invalid]);

  // Parse and check the conversation before spending anything on it
  let body;
  try {
    body = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body ?? "", "base64").toString() : (event.body ?? ""));
  } catch {
    return failure(400, CODES.invalid, REFUSED[CODES.invalid]);
  }
  const checked = check(body);
  if (!checked.messages) return failure(400, checked.code, REFUSED[checked.code]);
  const messages = ownTurns(checked.messages, body.messages);

  // Caps before the model call, so a flood costs DynamoDB writes, not tokens. If the caps
  // can't be counted (bad settings, a store outage, the deadline), nothing goes to the model
  const settings = config();
  if (!settings.perMinute || !settings.perHour || !settings.perDay || !settings.perDayEach || !settings.perDayUnchecked) {
    logError("config_error", { name: "InvalidCaps" });
    return failure(503, "unavailable", withHuman("Neo is unavailable. Try again later."), 300);
  }
  const ip = viewerIp(event);
  // The bot check runs after the per-visitor caps, so a flood never reaches Cloudflare
  let verified = true;
  let pass;
  const isHuman =
    human &&
    (async (signal) => {
      if (validPass(body.pass, ip)) return true;
      verified = await verifyToken(body.check, ip, human, { fetch: deps.fetch, signal });
      if (verified) pass = issuePass(ip);
      return verified;
    });
  // Its own limits hold a flood, so it goes first and a puzzle never spends one of the visitor's questions.
  // No answer sent, or the service down, leaves the small unchecked allowance
  if (verifier) {
    verified = false;
    const given = answerFields(body.verify);
    if (given) {
      try {
        const r = await before(Math.min(deadline, Date.now() + (deps.verifyMs ?? VERIFY_MS)), (signal) => verifier("gate.verify", { ...given, action: "neo", ...known(event), ...passes(event) }, signal));
        if (r.challenge) return json(409, { error: "One quick check.", code: "check_again", challenge: r.challenge });
        // A network flagged for abuse: Neo has no email step, so it rests
        if (r.reason === "email") return failure(403, "refused", withHuman("Neo is paused for your network for now."));
        // The check's table is turning requests away for load; nothing goes unchecked because of it
        if (r.reason === "busy") return failure(429, "busy", withHuman("Neo is busy. Try again in a moment."), 2);
        if (r.reason === "too_many") return failure(429, "cooldown", withHuman("Neo has had too many messages from your network. Try again later."), 3600);
        if (!r.ok) return failure(403, "refused", withHuman("Neo can't answer from here."));
        verified = !r.degraded;
      } catch (err) {
        logError("verify_error", err);
      }
    }
  }
  let blocked;
  try {
    blocked = await before(deadline, (signal) => allow(ip, { ...settings, again: repeated(messages), human: verifier ? () => verified : isHuman && (() => isHuman(signal)), client: deps.dynamo, signal }));
  } catch (err) {
    logError("limit_error", err);
    return failure(503, "unavailable", withHuman("Neo is busy. Try again in a minute."), 60);
  }
  if (blocked) {
    // Strikes are logged by level and reason only, so alarms and reviews can see abuse without an address
    if (blocked.reason && !blocked.waiting) console.log(JSON.stringify({ event: "strike", reason: blocked.reason, level: blocked.level }));
    // A day's cap turns every visitor away until midnight, so the owner hears of it (the cap-reached alarm)
    if (blocked.blocked === "daily" || (blocked.blocked === "unchecked" && !blocked.share)) console.log(JSON.stringify({ event: "cap_reached", cap: blocked.blocked }));
    if (blocked.blocked === "daily") return failure(429, "daily", `Neo has answered all it can for today. Try again tomorrow, or [book a call](${BOOKING}).`, blocked.retry);
    // No wait is named: the window would hold its send button for it, and sending again is what may help
    if (blocked.blocked === "unchecked") return failure(429, "unchecked", withHuman("Neo couldn't run its bot check and has no unchecked answers left today. Send it again, or reload the page."));
    return failure(429, "cooldown", cooldownText(blocked), blocked.retry);
  }
  return answer(event, deps, { messages, settings, ip, deadline, verified, pass });
}

// Bedrock's refusals that come before any tokens are read or written: its limits, a model it can't reach, a call it won't accept
const UNBILLED = new Set(["ThrottlingException", "ServiceQuotaExceededException", "ServiceUnavailableException", "ModelNotReadyException", "AccessDeniedException", "ResourceNotFoundException", "ValidationException"]);

// The model call for a request that has passed every check, then what follows it: metering, a strike for a flagged
// message, and a safe reply when the call fails
async function answer(event, deps, { messages, settings, ip, deadline, verified, pass }) {
  // One model call; only sizes and timing go to the logs
  const started = Date.now();
  try {
    const out = await before(deadline, (signal) => reply(messages, { corpus, directives, client: deps.bedrock, signal }));
    console.log(JSON.stringify({ event: "chat", turns: messages.length, ms: Date.now() - started, stop: out.stopReason, flagged: out.flagged, attempts: out.attempts, usage: out.usage }));
    // The model call is paid for whatever the reply turns out to be, so it is metered first. Best
    // effort and under the same deadline: a ledger that hangs or fails never costs the visitor the answer
    if (settings.creditsTable) {
      try {
        await before(deadline, (signal) =>
          recordUse(deps.dynamo ?? (defaultLedger ??= new DynamoDBClient({ maxAttempts: 2 })), settings.creditsTable, {
            id: event.requestContext?.requestId ?? randomUUID(),
            model: MODEL_ID,
            usage: out.usage,
            signal,
          }),
        );
      } catch (err) {
        logError("meter_error", err);
      }
    }
    if (!out.text) throw Object.assign(new Error("empty reply"), { name: "EmptyReply" });
    // A flagged message still gets its calm answer; enough of them start a cooldown from the next one.
    // Counting it is best effort and runs under what is left of the request deadline, with the same
    // abort signal as every other call: a store that hangs here never costs the visitor the reply
    // already paid for. (The caps before the model call stay fail-closed.) A timeout is logged as
    // a name only, never the question or the answer
    if (out.flagged) {
      try {
        const cooled = await before(deadline, (signal) => misuse(ip, { table: settings.table, client: deps.dynamo, signal }));
        if (cooled) console.log(JSON.stringify({ event: "strike", reason: "misuse", level: cooled.level }));
      } catch (err) {
        logError(err instanceof Timeout ? "misuse_timeout" : "limit_error", err);
      }
    }
    // A new pass for the window to keep, or word that this answer went out unchecked
    const sig = sign(out.text);
    return json(200, { reply: out.text, ...(sig && { sig }), ...(pass && { pass }), ...(!verified && { unchecked: true }) });
  } catch (err) {
    logError("chat_error", err);
    // A call the model refused before running cost nothing, so it doesn't use up one of the site's answers for the day.
    // A timeout may have been billed, and stays counted
    if (UNBILLED.has(err?.name)) {
      await before(deadline, (signal) => unspend({ table: settings.table, client: deps.dynamo, signal })).catch((e) => logError("unspend_error", e));
    }
    if (err instanceof Timeout || err?.name === "AbortError" || err?.name === "TimeoutError") {
      return failure(504, "timeout", withHuman("Neo took too long. Try again in a moment."), 10);
    }
    if (err?.name === "ThrottlingException" || err?.name === "ServiceQuotaExceededException") {
      // Not "busy": the window sends that again by itself, and each try would use up one of the visitor's questions
      return failure(503, "overloaded", withHuman("Neo is busy. Try again in a minute."), 60);
    }
    return failure(502, "unavailable", withHuman("Neo couldn't answer. Try again in a moment."), 30);
  }
}
