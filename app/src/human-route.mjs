// app/src/human-route.mjs - A way to reach a person, on the turns that need one.

import { clip } from "./contract.mjs";
import { BOOKING, EMAIL, HUMAN } from "./prompt.mjs";

// Urgent, security-incident, health-data, and hostile messages: the latest visitor message
const NEEDS_HUMAN =
  /\b(phish\w*|clicked|hacked|breach\w*|ransomware|compromised|scam\w*|fraud\w*|stolen|leaked|infected|malware|virus|emergency|urgent\w*|incident|asap|patients?|hipaa|phi|health (data|records?)|medical records?|useless|stupid|idiot\w*|worthless|garbage|pathetic|terrible|shut up|waste of)\b/i;

// A visitor asking whether neon1 can help ("can you", "pueden", 你们能), and a reply that offers
// neon1's work or quotes a published range: the next step is a person, so the route is offered
const ASKS_HELP = /\b(can|could|would|will) (you|neon1)\b|\bdo you (work|offer|help|take|support|handle)\b|\bis that something you\b|\bpueden?\b|\bpouvez\b|你们(能|可以)|能不能/i;
const OFFERS_WORK = /\bneon1 (can|could|would|puede|peut|helps|does|offers|delivers|provides|covers|takes)\b|neon1 (可以|能)|\$\d/i;
const NON_ENGLISH = /[\u4e00-\u9fff¿¡ñ]|\b(pueden?|tengo|ayud\w*|bonjour|pouvez|aider)\b/i;

// A reply that sends the visitor to "the free call" or a proposal after a call, with no way to book it
const CALL_NAMED = /\b(the |a )?free (30-minute )?(first )?call\b|\b(the|a) first call\b|\bproposal after (a|the|our) (free |first )?(call|talk)\b/i;
// Certification and cost questions: a reply that answers about neon1, or with a dollar figure,
// also offers the route to a person
const ASKS_CERT = /\b(certif\w*|credentials?|accredit\w*|SOC ?2|ISO ?27001)\b/i;
export const ASKS_COST = /\b(cost|costs|price|pricing|how much|ballpark|budget|charge)\b|cuánto|combien|多少钱|费用|价格/i;

// "What is SOC 2?", "How does a project run?": a question that asks what something is, not for help
const ASKS_WHAT = /^\W*(what(['’]s| is| are)|how (does|do) (a|an|the|neon1|1neon|bright)\b|who (is|are)\b)(?![^?]*\b(should|can|could) (i|we)\b)/i;
// The first mention of the call that isn't already a link
const CALL_WORDS = /(?<!\[[^\]]*)\b(free 30-minute (?:first )?call|free (?:first )?call|first call)\b(?![^[]*\]\()/i;

// A reply that names the call without a way to book it gets the link on those words, not a line added after
export const linkCall = (text) => (hasRoute(text) ? text : text.replace(CALL_WORDS, `[$1](${BOOKING})`));

// Whether text already gives a way to reach a person
export const hasRoute = (text) => text.includes(EMAIL) || text.includes(BOOKING);

// The closing line in the visitor's language, read from the question's words or script
export function humanTail(question) {
  const mail = `[${EMAIL}](mailto:${EMAIL})`;
  if (/[\u4e00-\u9fff]/.test(question)) return `如需进一步帮助，可发邮件至 ${mail}，或[预约免费的 30 分钟电话](${BOOKING})。`;
  if (/[¿¡ñ]|\b(pueden|puede|tengo|ayud\w*|hola|cuánto|negocio)\b/i.test(question)) return `neon1 puede ayudarte directamente: escribe a ${mail} o [reserva la llamada gratuita de 30 minutos](${BOOKING}).`;
  if (/\b(bonjour|combien|pouvez|vous|est-ce)\b/i.test(question)) return `neon1 peut vous aider directement : écrivez à ${mail} ou [réservez l'appel gratuit de 30 minutes](${BOOKING}).`;
  return `neon1 can help directly: ${HUMAN}.`;
}

/**
 * Where an urgent, incident, health-data, or hostile turn, or a "can you help" turn whose reply
 * offers neon1's work, has no email or booking link, a closing line offers neon1 in the
 * visitor's language. Replies that already carry either are left alone. With `max`, the reply is
 * shortened first so the closing line always fits, since clipping after it would cut the route off.
 */
export function ensureHuman(text, question = "", max = Infinity) {
  if (hasRoute(text)) return text;
  // Urgent, incident, health-data, and hostile turns keep the full closing line, with the email
  if (!NEEDS_HUMAN.test(question)) {
    // A dollar figure on a cost question keeps the full line too, so the visitor can ask about it
    const linked = ASKS_COST.test(question) && /\$\d/.test(text) ? text : linkCall(text);
    if (linked !== text) return linked;
    if (ASKS_WHAT.test(question) && !ASKS_COST.test(question) && !ASKS_HELP.test(question)) return text;
  }
  // A reply in Spanish, French, or Chinese that speaks of neon1 at all answers a "can you help" turn
  const mentions = NON_ENGLISH.test(question) ? /neon1/i.test(text) : OFFERS_WORK.test(text);
  if (!NEEDS_HUMAN.test(question) && !(ASKS_HELP.test(question) && mentions) && !(!NON_ENGLISH.test(question) && OFFERS_WORK.test(text) && /\bneon1 (offers|delivers|provides|covers|takes|builds|designs)\b/i.test(text)) && !(ASKS_COST.test(question) && /\$\d/.test(text)) && !(ASKS_CERT.test(question) && /neon1|the pages/i.test(text)) && !CALL_NAMED.test(text)) return text;
  const tail = `\n\n${humanTail(question)}`;
  return `${Number.isFinite(max) ? clip(text, max - tail.length) : text}${tail}`;
}
