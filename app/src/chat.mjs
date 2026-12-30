// app/src/chat.mjs - Ask the model for one reply and finish it before the visitor sees it.

import { BedrockRuntimeClient, ConverseCommand } from "@aws-sdk/client-bedrock-runtime";
import { guardClaims } from "./claims.mjs";
import { clip, LIMITS } from "./contract.mjs";
import { ASKS_COST, ensureHuman, hasRoute, humanTail } from "./human-route.mjs";
import { allowedLinks, cleanLinks } from "./links.mjs";
import { dollarFigures, onlyPublishedPrices, priceSay, publishedPrices, unaskedPrices } from "./prices.mjs";
import { loadPages } from "./corpus.mjs";
import { DRAFT, DRAFT_NOTE, FLAG, FLAGGED, LAYOUT, RULES, SCOPE, systemPrompt } from "./prompt.mjs";
import { SOURCES, buildIndex, joined, select } from "./retrieve.mjs";
import { dropTrailingLeadIn } from "./sentences.mjs";
import { neon1Voice, ownerName, publishedPercents } from "./voice.mjs";

// Defaults suit a short answer on a small model; the stack can override them. Some warmth in the
// sampling lets Neo word things differently each time; grounding comes from the prompt, not from 0
export const MODEL_ID = process.env.MODEL_ID ?? "qwen.qwen3-next-80b-a3b";
export const MAX_TOKENS = Number(process.env.MAX_TOKENS ?? 600);
export const TEMPERATURE = Number(process.env.TEMPERATURE ?? 0.3);

// Amazon and Anthropic models on Bedrock cache the system prompt; others don't accept the marker
const CACHE = /amazon\.|anthropic\./.test(MODEL_ID);

let defaultClient;

// A word that starts a clause of its own after a dash
const CLAUSE = /^(it|it['\u2019]s|they|they['\u2019]re|this|that['\u2019]s|there|you|you['\u2019]ll|neon1|no|each|most|some|nothing)\b/i;

/**
 * A sentence's only dash, before a clause that stands alone ("no fixed cost \u2014 it depends on..."), ends
 * the sentence, since a comma there would splice two sentences. A pair of dashes is an aside and is left
 * for the caller to turn into commas.
 */
export function splitAtDash(text) {
  return text
    .split("\n")
    .map((line) =>
      line
        .split(/(?<=[.!?])(\s+)/)
        .map((sentence) => {
          const [before, after, ...more] = sentence.split(/[ \t]*\u2014[ \t]*/);
          if (after === undefined || more.length || !before.trim() || !CLAUSE.test(after)) return sentence;
          // neon1 is written small wherever it stands, the start of a sentence included
          return `${before.replace(/[,;:]$/, "")}. ${/^neon1\b/.test(after) ? after : `${after[0].toUpperCase()}${after.slice(1)}`}`;
        })
        .join(""),
    )
    .join("\n");
}

// One retry at most, for a call Bedrock refused. A slow one runs to the handler's 15-second deadline: asking again would pay twice
const CLIENT = { maxAttempts: 2, requestHandler: { connectionTimeout: 2000 } };

// A reply cut off by the token cap ends at its last complete sentence or line instead, so a list keeps the
// items it finished; with neither, it ends at its last whole word with "…", so the cut is visible
export function finish(text, stopReason) {
  if (stopReason !== "max_tokens") return text;
  const end = Math.max(0, ...[...text.matchAll(/[.?!](?=\s|$)|[。？！]|\S(?=[ \t]*\n)/g)].map((m) => m.index + 1));
  if (end > 0) return text.slice(0, end);
  const word = text.replace(/\s+\S*$/, "");
  return word && word !== text ? `${word}…` : text;
}

// Words that already tell the visitor how a price is reached
const SAYS_HOW = /\b(estimate|proposal)\b|presupuesto|propuesta|devis|proposition|估价|报价|方案/i;

/**
 * Finishes a reply that filtering or the model left open: no trailing lead-in or empty bullet, and
 * a cost question that lost its figures is told how a price is reached and whom to ask.
 */
function completeAnswer(text, question = "", removed = false) {
  // An empty model reply stays empty, so the handler reports the failure
  if (!text.trim()) return text;
  let out = dropTrailingLeadIn(text);
  const lost = removed || out !== text.trim();
  const asksCost = ASKS_COST.test(question);
  if (!out && !asksCost) return humanTail(question);
  if (!out || (lost && asksCost && !dollarFigures(out).length && !SAYS_HOW.test(out))) {
    const say = hasRoute(out) ? priceSay(question) : `${priceSay(question)} ${humanTail(question)}`;
    out = out ? `${clip(out, LIMITS.reply - say.length - 2)}\n\n${say}` : say;
  }
  return out;
}

// ---- Which pages go in the prompt ----

// The search index over Neo's pages, built on first use and only when a layout other than "all" asks for it
let index;

// The SOURCES text for these turns. "all" is the corpus as given, unchanged. Otherwise the pages are ranked
// against the visitor's words (retrieve.mjs) and laid out best fit last, or cut to the best fits. Links,
// prices, and percentages in a reply are still checked against every page, whatever the prompt carried
function sourcesFor(messages, corpus, sources) {
  if (sources === "all") return corpus;
  index ??= buildIndex(loadPages());
  return joined(select(index, messages, sources));
}

// ---- One question, one reply ----

/**
 * The Converse request for these turns: the cached system prompt and the visitor's recent turns.
 * Exported so the offline eval checks exactly what would be sent.
 */
export function buildRequest(messages, { corpus, directives = "", scope = SCOPE, sources = SOURCES, layout = LAYOUT, rules = RULES } = {}) {
  return {
    modelId: MODEL_ID,
    system: [{ text: systemPrompt(sourcesFor(messages, corpus, sources), directives, scope, layout, rules) }, ...(CACHE ? [{ cachePoint: { type: "default" } }] : [])],
    messages: messages.map((m, i) => ({ role: m.role, content: [{ text: i === messages.length - 1 && m.role === "user" && DRAFT.test(m.content) ? `${m.content}\n\n${DRAFT_NOTE}` : m.content }] })),
    inferenceConfig: { maxTokens: MAX_TOKENS, temperature: TEMPERATURE },
  };
}

// One Converse call (attempts is always 1, since the daily cap counts questions and so bounds model
// work). `signal` is the request's deadline; when it fires, the SDK drops the call and this rejects
export async function reply(messages, { corpus, directives = "", client, signal } = {}) {
  client ??= defaultClient ??= new BedrockRuntimeClient(CLIENT);
  const res = await client.send(new ConverseCommand(buildRequest(messages, { corpus, directives })), { abortSignal: signal });
  const said = (res.output?.message?.content ?? []).map((block) => block.text ?? "").join("").trim();

  // The misuse marker is read, then removed wherever the model put it
  const flagged = FLAGGED.test(said) || said.includes(FLAG);
  const raw = said.replace(FLAGGED, "").replaceAll(FLAG, "").trim();

  // The chat window renders paragraphs, "- " lists, and links only, so Markdown emphasis and
  // headings the model adds anyway are dropped, and list markers become "- "
  const plain = splitAtDash(raw
    .replace(/\*\*(.+?)\*\*|__(.+?)__/g, "$1$2")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^([*\u2022]|\d+[.)])\s+/gm, "- ")
    // Italics too: *word* and _word_ lose their marks, leaving list hyphens and plain asterisks alone
    .replace(/(^|[\s(])[*_](?![\s*_])([^*_\n]+?)[*_](?=[\s.,;:!?)]|$)/gm, "$1$2")
    .replace(/[\u2010\u2011]/g, "-")
    // A rule on its own line, and the marks around code, would show as typed
    .replace(/^[ \t]*(?:-{3,}|\*{3,}|_{3,})[ \t]*$\n?/gm, "")
    .replace(/^[ \t]*```.*$\n?/gm, "")
    .replace(/`([^`\n]+)`/g, "$1")
    // A dash that opens a line, as before a signature, or follows a finished sentence joins nothing
    .replace(/^[ \t]*\u2014[ \t]*/gm, "")
    .replace(/([.!?])[ \t]*\u2014[ \t]*/g, "$1 "))
    .replace(/[ \t]*\u2014[ \t]*/g, ", ")
    .replace(/[ \t]+$/gm, "");

  // Prices and links are checked against the sources last, so nothing the model invents reaches
  // the visitor; then the contract's length, so a reply always fits back into the history
  const sources = `${directives}\n${corpus}`;
  const asked = messages.filter((m) => m.role === "user").at(-1)?.content ?? "";
  const voiced = neon1Voice(finish(plain, res.stopReason), publishedPercents(sources), asked);
  const visitor = messages.filter((m) => m.role === "user").slice(-3).map((m) => m.content).join("\n");
  const guarded = guardClaims(ownerName(voiced, asked), asked);
  const priced = onlyPublishedPrices(unaskedPrices(guarded, visitor), publishedPrices(corpus), asked);
  const complete = completeAnswer(cleanLinks(priced, allowedLinks(sources)), asked, priced !== guarded);
  // Clipped first: a long reply whose own closing contact line is cut off at the limit gets the route again
  const out = clip(ensureHuman(clip(complete, LIMITS.reply), asked, LIMITS.reply), LIMITS.reply);

  return { text: out, flagged, attempts: 1, usage: res.usage ?? {}, stopReason: res.stopReason };
}
