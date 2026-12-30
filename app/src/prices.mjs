// app/src/prices.mjs - Neo names only the prices the pricing page publishes.

import { humanTail } from "./human-route.mjs";
import { HUMAN } from "./prompt.mjs";
import { dropSentences } from "./sentences.mjs";

// Money in the forms a reply might write it: $1,000, $1k, 1 000 $, 750 USD, and other currencies, 500 € or 500美元
const DOLLARS = /[$€£¥]\s?(\d[\d,]*(?:\.\d+)?)\s?([kK])?\b|(\d[\d,. \u00a0\u202f]*\d|\d)\s?(?:[$€£¥]|(?:USD|EUR|GBP|dollars|dólares|euros?|pesos)\b|美元|美金|欧元|元(?!素))/giu;

export function dollarFigures(text) {
  const out = [];
  for (const m of text.matchAll(DOLLARS)) {
    const digits = (m[1] ?? m[3]).replace(/[,\s\u00a0\u202f]/g, "").replace(/\.(?=\d{3}\b)/g, "");
    const n = Number(digits) * (m[2] ? 1000 : 1);
    if (Number.isFinite(n)) out.push(n);
  }
  return out;
}

// Every figure on the pricing page (corpus/company/pricing.md), which is the only place Neo may
// take a price from. The page publishes none today, so no figure passes
export function publishedPrices(corpus) {
  const page = corpus.split(/\n---\n/).find((doc) => /^# How (?:neon1 prices its work|I price my work)/m.test(doc)) ?? "";
  return new Set(dollarFigures(page));
}

/**
 * Drop any sentence that names a dollar figure the pricing page doesn't publish, such as an
 * hourly rate, a made-up quote, or a vendor's price the model remembers. If nothing would be left,
 * the reply says where prices come from instead.
 */
export function onlyPublishedPrices(text, prices, question = "") {
  const bad = (t) => dollarFigures(t).some((n) => !prices.has(n));
  if (!bad(text)) return text;
  const say = priceSay(question);
  return dropSentences(text, bad) || (say === PRICE_SAY ? `${say} You can ${HUMAN}.` : `${say} ${humanTail(question)}`);
}

// The directives give a price range only when the visitor asks about cost, and a model that
// volunteers one to a "can you help" question tends to blend two ranges. A reply to a visitor who
// hasn't raised cost, price, a rate, a discount, a deposit, or how long a job takes loses its
// dollar sentences
const PRICE_TALK = /\b(cost\w*|price\w*|pricing|how much|ballpark|budget\w*|charg\w*|rates?|fees?|discounts?|deals?|up front|upfront|deposit|invoice\w*|quotes?|quoted|cheap\w*|smallest|afford\w*|expensive|pay|paid|payments?|worth|money|dollars?|how long|timeline|turnaround|duration|\$)\b|\$|cuánto|combien|多少钱|费用|价格|precio|prix/i;

export function unaskedPrices(text, visitor = "") {
  if (PRICE_TALK.test(visitor) || !dollarFigures(text).length) return text;
  return dropSentences(text, (t) => dollarFigures(t).length > 0) || text;
}

// How a price is reached, for a cost answer that lost its figures
const PRICE_SAY = "The price for your work comes in a written estimate after the first call.";

export function priceSay(question) {
  if (/[\u4e00-\u9fff]/.test(question)) return "具体价格会在首次通话后以书面估价给出。";
  if (/[¿¡ñ]|\b(cuánto|precio|hola|negocio)\b/i.test(question)) return "El precio de su trabajo se da en un presupuesto por escrito después de la primera llamada.";
  if (/\b(bonjour|combien|vous|est-ce)\b/i.test(question)) return "Le prix de votre projet figure dans un devis écrit après le premier appel.";
  return PRICE_SAY;
}
