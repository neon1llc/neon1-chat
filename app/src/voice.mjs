// app/src/voice.mjs - neon1's voice: neon1 for the work, and no invented clients or numbers.

import { DRAFT } from "./prompt.mjs";

// The model often copies the sources' first person ("I've set up...") for neon1's work, and adds
// "similar work for bakeries" claims no case study makes. Prompt rules alone haven't held, so the
// common forms are rewritten or dropped here, in English, Spanish, French, and Chinese, with no
// second model call. Neo's "I" about itself is left alone.
const AP = "['’]";
// Third-person forms for the first-person verbs the rules above rewrite
const THIRD = {
  do: "does", "step in": "steps in", provide: "provides", design: "designs", handle: "handles", assess: "assesses",
  review: "reviews", map: "maps", deliver: "delivers", offer: "offers", keep: "keeps", "hand over": "hands over",
  fix: "fixes", connect: "connects", "focus on": "focuses on", "specialize in": "specializes in", run: "runs",
  create: "creates", scope: "scopes", bring: "brings", use: "uses", charge: "charges", send: "sends", take: "takes",
  build: "builds", test: "tests", document: "documents", help: "helps", work: "works",
};
const VERBS = Object.keys(THIRD).join("|");
const VOICE = [
  [new RegExp(`\\bI${AP}ve (set up|helped|built|connected|done|worked|moved|automated|created|designed|configured)\\b`, "g"), "neon1 has $1"],
  [new RegExp(`\\bI${AP}ll (suggest|recommend|propose|work|use|need|map|set up|build|help)\\b`, "g"), "neon1 will $1"],
  [/\b(Yes|yes), I can help\b/g, "$1, neon1 can help"],
  [/(^|[.!?]\s+)I can help (you )?(connect|set up|fix|get|map|design|debug|with that)\b/gm, "$1neon1 can help $2$3"],
  [/(^|[.!?]\s+)I help\b/gm, "$1neon1 helps"],
  [/\bI do (debug|repair|fix|build)\b/g, "neon1 does $1"],
  [new RegExp(`\\bI don${AP}t (debug|repair|fix|build)\\b`, "g"), "neon1 doesn't $1"],
  [/\bI work (remotely|on[ -]site)\b/g, "neon1 works $1"],
  [/\bI can (come|work) (to your office|on[ -]site)\b/g, "neon1 can $1 $2"],
  [/\bwithout (me|us)\b/g, "without neon1"],
  [new RegExp(`\\bI${AP}d (start|begin|check|look|suggest|recommend|map|set up|build|help|use|need|walk|review|test)\\b`, "g"), "neon1 would $1"],
  [/\bI can do (that|this)\b/g, "neon1 can do $1"],
  [/\bmy (scope|services|clients|schedule|hours|work)\b/g, "neon1's $1"],
  [/\bafter we talk\b/g, "after you talk with neon1"],
  [/(^|[.!?]\s+)I work with\b/gm, "$1neon1 works with"],
  [/(^|[.!?]\s+|, and )I (built|set up|moved|connected|automated)\b/gm, "$1neon1 $2"],
  [/(^|[.!?]\s+)I can help\b/gm, "$1neon1 can help"],
  [/\bI can help (you )?(design|build|set up|connect|migrate|review|assess|scope)\b/g, "neon1 can help $1$2"],
  [/\bI do (this|the|that) work myself\b/g, "neon1 does $1 work itself"],
  [/\bI[’']m not (a|an) (replacement|substitute)\b/g, "neon1 isn't $1 $2"],
  [/\bI[’']m (a|an) (focused|independent) (partner|engineer|practice)\b/g, "neon1 is $1 $2 $3"],
  [new RegExp(`\\bI don${AP}t (replace|offer|provide|take|handle|run|do|cover|issue|hold)\\b`, "g"), "neon1 doesn't $1"],
  [new RegExp(`\\bI (step in|provide|design|handle|assess|review|map|deliver|offer|keep|hand over|fix|connect|focus on|specialize in|run|create|scope|bring|use|charge|send|take|build|test|document)\\b`, "g"), (_, v) => `neon1 ${THIRD[v] ?? v}`],
  // "we" and "our" for neon1: the pages are one person's, and Neo is not part of neon1
  [new RegExp(`\\b[Ww]e don${AP}t\\b`, "g"), "neon1 doesn't"],
  [new RegExp(`\\b[Ww]e${AP}ve (helped|set up|built|connected|done|worked|moved|automated|created|designed|configured)\\b`, "g"), "neon1 has $1"],
  [new RegExp(`\\b[Ww]e (help|do|focus on|offer|work|take|build|handle|hand over|connect|provide|specialize in|assess|design|fix|map|test|document|deliver|keep|run|create|scope|bring|use|charge|send|step in)\\b`, "g"), (_, v) => `neon1 ${THIRD[v] ?? `${v}s`}`],
  [/\b[Ww]e (can|will|won[’']t|can[’']t|could|would)\b/g, "neon1 $1"],
  // Past work told as "we": the pages' case studies are neon1's
  [/\b[Ww]e (helped|built|moved|connected|automated|designed|set up|created|migrated)\b/g, "neon1 $1"],
  [/\bourselves\b/g, "itself"],
  [/\bour (services|work|clients|projects|process|case studies|team)\b/gi, "neon1's $1"],
  [/(^|[.!?]\s+)I take (on )?\b/gm, "$1neon1 takes $2"],
  [new RegExp(`\\bI can${AP}t commit\\b`, "g"), "neon1 can't commit"],
  [new RegExp(`\\bI${AP}ll send\\b`, "g"), "neon1 will send"],
  [/\bmy (current )?workload\b/g, "neon1's $1workload"],
  [/,? (just )?(like|as) neon1 has done for (other |many |similar )?[^.!?\n]*(?=[.!?])/g, ""],
  // Spanish and French: the common ways the model offers neon1's help in the first person
  [/\b(Sí|sí), (puedo|podemos) ayudar(te|le|les)?\b/g, "$1, neon1 puede ayudar$3"],
  [/(^|[.!?¡¿]\s*)(Puedo|Podemos) ayudar(te|le|les)\b/gm, "$1neon1 puede ayudar$3"],
  [/\b(puedo|podemos) ayudar(te|le|les)\b/g, "neon1 puede ayudar$2"],
  [/\b(Oui|oui), (je peux|nous pouvons) vous aider\b/g, "$1, neon1 peut vous aider"],
  [/(^|[.!?]\s*)(Je peux|Nous pouvons) vous aider\b/gm, "$1neon1 peut vous aider"],
];
// Chinese: 我们 (we) for neon1's work, and 我 offering help, become neon1. Neo's own 我 (我可以说明,
// "I can explain") stays, since only offers of help and setup are rewritten
const VOICE_ZH = [
  [/我们(不|可以|能|会|提供|的服务|也)/g, "neon1 $1"],
  [/我(可以|能|会)(帮|为|替|给)(您|你)/g, "neon1 $1$2$3"],
];
// A sentence claiming neon1 did work for a kind of client: these are dropped
const CLIENT_CLAIM =
  /\b(hemos|ha) ayudado a (otros |muchos )?(negocios|clientes|empresas|tiendas)\b|\bneon1 (has|had) (set up|helped|built|done|worked|moved|automated|connected)\b[^.!?\n]*\b(similar|for (other |small |many |owner-run )?(bakeries|restaurants|clinics|retailers|shops|stores|clients|businesses|teams|offices)|other (bakeries|restaurants|shops|stores|businesses|clients))|\bneon1 (has|had) helped (small |local )?(clients|businesses|teams|owners|other|similar|many)\b/i;

// A sentence tying an outcome percentage to neon1 ("often reducing bills by 30% to 60%") is dropped
// unless every percentage in it is one the sources publish: a case study's own measured result
// (recall 72% to 94%) is evidence and stays; an invented statistic doesn't
const PERCENT = /(\d+(?:\.\d+)?) ?(?:%|percent)/gi;
const NEON1_PERCENT = /\bneon1\b[^.!?\n]*\d+ ?(%|percent)|\b\d+ ?(%|percent)[^.!?\n]*\bneon1\b/i;

// Every percentage the sources contain, as numbers
export function publishedPercents(sources) {
  return new Set([...sources.matchAll(PERCENT)].map((m) => Number(m[1])));
}

const inventedPercent = (sentence, known) =>
  NEON1_PERCENT.test(sentence) && [...sentence.matchAll(PERCENT)].some((m) => !known.has(Number(m[1])));

// The owner's name belongs to a question about them (About has the name). In any other reply, work and contact are neon1's,
// and everything else said of the person, such as a certification or a past job, is "neon1's owner": neon1 holds none
const ASKS_OWNER = /\b(who|whose|owner|owns?|founder|founded|ceo|boss|person behind|does the work|yourself|pradeep|tathineni|qui[eé]n|due[nñ]o|qui (est|dirige)|fondateur)\b|谁|老板|创始人/i;
const OWNER = [[/[\u4e00-\u9fff]/, "neon1 的所有者"], [/[¿¡ñ]|\b(tiene|es|cuenta con|puede|su)\b/i, "el propietario de neon1"], [/\b(détient|possède|peut|votre|une)\b/i, "le propriétaire de neon1"], [/^/, "neon1's owner"]];
const PERSONAL = /certif|credential|degree|diploma|postgraduate|universit|universidad|college|studied|graduat|r[eé]sum[eé]|career|background|\b(years|formerly|previous(ly)?|employ\w*|jobs?)\b|título|diplôme|认证|证书|大学/i;
const NAMED = /(\b(?:[Aa]sk|[Ee]mail|[Cc]all|[Cc]ontact|[Rr]each|[Mm]essage|with|from|to|by) )?\bPradeep(?: Tathineni)?\b/g;
const DOES_WORK = new RegExp(`^ (?:can|could|will|would|puede|peut|${Object.values(THIRD).join("|")})\\b`, "i");
// What only a person has, however the model words it: "neon1 holds AWS Certified Cloud Practitioner"
const OWN_CREDENTIAL = /\b(?:neon1|I|[Ww]e)( (?:currently |also )?)(holds?|ha(?:s|ve)|earned|renewed|completed|maintains?|carr(?:y|ies)|tiene|cuenta con|détient|possède)\b(?=[^.!?\n]*\b(?:AWS Certified|Cloud Practitioner|postgraduate|University of Texas)\b)/g;
const HOLDS = { hold: "holds", have: "has", maintain: "maintains", carry: "carries" };

export function ownerName(text, question = "") {
  // "neon1's owner, Pradeep Tathineni, holds" already says whose it is
  const sentences = (ASKS_OWNER.test(question) ? text : text.replace(/\b(neon1['’]s owner)(?:, Pradeep(?: Tathineni)?,| Pradeep(?: Tathineni)?\b)/g, "$1").replace(/\bPradeep(?: Tathineni)?, (neon1['’]s owner),/g, "$1")).split(/((?<=[.!?。])\s+|\n+)/);
  return sentences.map((s) => {
    const owner = OWNER.find(([re]) => re.test(s))[1];
    const held = s.replace(OWN_CREDENTIAL, (_, gap, verb) => `${owner}${gap}${HOLDS[verb] ?? verb}`);
    if (ASKS_OWNER.test(question)) return held;
    return held.replace(NAMED, (match, lead, at) => {
      const working = lead || DOES_WORK.test(held.slice(at + match.length));
      return `${lead ?? ""}${working && !PERSONAL.test(held) ? "neon1" : owner}`;
    });
  }).join("");
}

// "I design, build, or fix" becomes "neon1 designs, builds, or fixes": the verbs after the first follow it
const LISTED_VERBS = new RegExp(`\\bneon1 (?:${Object.values(THIRD).join("|")})(?:,? (?:and |or )?(?:${VERBS})(?=,| and | or | \\w))+`, "g");
const BARE_VERB = new RegExp(`(,? (?:and |or )|, )(${VERBS})\\b`, "g");
// "neon1 builds just enough, then hand it over": a verb after ", then" or ", and then" in the same sentence follows too
const THEN_VERB = new RegExp(`(\\bneon1 (?:${Object.values(THIRD).join("|")})\\b[^.!?\\n]*?, (?:and )?then )(${VERBS}|hand)\\b`, "g");

// Rewrites first-person offers (English, Spanish, French, Chinese) to name neon1, and drops
// sentences that claim client work or percentages the sources do not publish, unless nothing would be left
export function neon1Voice(text, percents = new Set(), question = "") {
  let out = VOICE_ZH.reduce((t, [re, to]) => t.replace(re, to), text);
  if (!/[a-z]/i.test(out)) return out;
  // In words written for the visitor to send, "we" is the visitor's own business
  if (!DRAFT.test(question)) out = VOICE.reduce((t, [re, to]) => t.replace(re, to), out).replace(LISTED_VERBS, (all) => all.replace(BARE_VERB, (_, lead, verb) => lead + THIRD[verb])).replace(THEN_VERB, (_, lead, verb) => lead + (THIRD[verb] ?? `${verb}s`));
  const bad = (s) => CLIENT_CLAIM.test(s) || inventedPercent(s, percents);
  const kept = out
    .split("\n")
    .map((line) => (bad(line) ? line.split(/(?<=[.?!])\s+/).filter((s) => !bad(s)).join(" ") : line))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return kept || out;
}
