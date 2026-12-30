// app/src/turns.mjs - Neo's replies are signed, so an earlier one that comes back with a question is known to be Neo's own.
//
// The API signs each reply and the chat window sends the signature back with that turn (neon1-site shared/chat.js).
// A turn without a good signature keeps its place, so the turns still alternate, but its words aren't passed on.

import { createHmac, timingSafeEqual } from "node:crypto";

export const UNKNOWN_TURN = "(That earlier answer isn't available.)";

const mac = (text, secret) => createHmac("sha256", secret).update(`turn|${text}`).digest("base64url");

/** The signature for a reply, or nothing when no secret is set (a local run) */
export const sign = (text, secret = process.env.HASH_SALT) => (secret ? mac(text.trim(), secret) : undefined);

/** The checked turns, with any reply Neo didn't sign replaced. `sent` is the request's own list, in the same order */
export function ownTurns(messages, sent, secret = process.env.HASH_SALT) {
  if (!secret) return messages;
  return messages.map((m, i) => {
    if (m.role !== "assistant") return m;
    const given = Buffer.from(String(sent[i]?.sig ?? ""));
    const want = Buffer.from(mac(m.content, secret));
    return given.length === want.length && timingSafeEqual(given, want) ? m : { role: m.role, content: UNKNOWN_TURN };
  });
}
