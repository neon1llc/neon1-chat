// app/src/human.mjs - Cloudflare Turnstile, the invisible bot check on Neo's chat.
//
// The window sends a Turnstile token with its first question. A good one earns a signed pass, bound
// to the visitor's network, so later questions need no new token. A question with neither is still
// answered, from a small daily allowance of its own, so a visitor whose browser blocks the check is
// served and a bot without it can't use up the day. Off unless both keys are set.

import { createHmac, timingSafeEqual } from "node:crypto";
import { network } from "./limits.mjs";

const VERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
export const PASS_SECONDS = 3600;
const TOKEN_MAX = 2048; // Cloudflare's own limit
const TIMEOUT_MS = 3000;
// Cloudflare's published test secrets answer for a made-up hostname and action
const TEST_SECRET = /^[123]x0{10}/;

export function humanConfig(env = process.env) {
  const secret = env.TURNSTILE_SECRET;
  const siteKey = env.TURNSTILE_SITE_KEY;
  if (!secret || !siteKey) return null;
  return { secret, siteKey, hosts: (env.TURNSTILE_HOSTS ?? "neon1.tech,www.neon1.tech").split(",") };
}

const sign = (ip, expires, salt) => createHmac("sha256", salt).update(`human|${network(ip)}|${expires}`).digest("hex").slice(0, 32);

export function issuePass(ip, now = Date.now(), salt = process.env.HASH_SALT ?? "") {
  const expires = Math.floor(now / 1000) + PASS_SECONDS;
  return `${expires}.${sign(ip, expires, salt)}`;
}

export function validPass(pass, ip, now = Date.now(), salt = process.env.HASH_SALT ?? "") {
  const [, expires, mac] = (typeof pass === "string" && /^(\d{10})\.([0-9a-f]{32})$/.exec(pass)) || [];
  if (!mac || Number(expires) <= now / 1000) return false;
  return timingSafeEqual(Buffer.from(mac), Buffer.from(sign(ip, Number(expires), salt)));
}

// True only when Cloudflare accepts the token. Any failure to ask counts as unchecked, never as an error
export async function verifyToken(token, ip, { secret, hosts }, { fetch = globalThis.fetch, signal } = {}) {
  if (typeof token !== "string" || !token || token.length > TOKEN_MAX) return false;
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  try {
    const res = await fetch(VERIFY, {
      method: "POST",
      body: new URLSearchParams({ secret, response: token, remoteip: ip }),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!res.ok) return false;
    const out = await res.json();
    if (out.success !== true) return false;
    return TEST_SECRET.test(secret) || (hosts.includes(out.hostname) && out.action === "neo");
  } catch (err) {
    console.error(JSON.stringify({ event: "human_check_error", name: err?.name ?? "Error" }));
    return false;
  }
}
