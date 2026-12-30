// app/src/retrieve.mjs - Which pages fit a question, and how the pages are laid out in the prompt.
//
// Neo's prompt carries every page. That keeps anything from being missed, but the page that holds
// the answer can sit tens of thousands of words from the question. This file ranks the pages
// against the visitor's words with BM25 (Robertson and Zaragoza, the ranking Lucene and
// Elasticsearch use by default), weighting a page's title and headings above its body as BM25F
// does, so the prompt can put the pages that fit nearest the question, or carry only those.
// No model call and no network: the index is built once from the pages already in memory.
//
// SOURCES picks the layout. "all" (the default) is every page in authority order, exactly as
// before. "ranked" is every page, the best fit last. "top:N" is the pages always carried
// (ALWAYS) and the N best fits, best last. app/eval/recall.mjs measures whether the right page is found.

// Words too common to tell pages apart
const STOP = new Set(
  "a an and are as at be been but by can could did do does for from had has have how i if in into is it its just me my of on or our so than that the their them then there these they this to too us was we were what when where which who why will with would you your about also any each more most not only other out over own same some such up very s t d ll re ve m im dont whats guys exactly actually really something anything everything thing things people usually kind like want need get got one lot way even still ok okay hi hello please thanks".split(" "),
);

// The same thing in a visitor's words and in the pages' words. A visitor who says "wifi", "quote", or
// "QuickBooks" means what the pages call networks, pricing, and workflow automation, and shares no word
// with them. Each line is one subject: the words visitors use for it, then the pages' words for it, which
// are searched as well. Subjects, never single questions: add a visitor's word to the subject it belongs to
const SUBJECTS = [
  ["orders order spreadsheet spreadsheets sheet sheets excel form forms retype retyping invoices invoice invoicing quickbooks shopify square gusto netsuite xero sync syncing integrate integrates integration connect inventory stock instagram messages accounting payroll pos", "workflow automation"],
  ["wifi wi-fi router internet cameras camera segmented iot dropping coverage", "networks connected devices"],
  ["laptop laptops printer printers computer computers phone phones screen tablet setup", "general tech support"],
  ["phishing phished clicked hacked breach breached virus malware ransomware scam compromised", "security first hour wrong incident"],
  ["training train teach awareness workshop", "security awareness sessions"],
  ["cost costs charge rate quote price prices ballpark budget discount discounts cheap cheapest smallest deposit upfront front pay zelle money fee fees expensive", "prices pricing estimate"],
  ["long take takes weeks deadline monday tuesday wednesday thursday friday saturday sunday weekend daytime tonight tomorrow free available capacity start visit come onsite on-site remote", "contact hours typical schedule"],
  ["owner team founder worked jobs job background experience who employers career", "about owner experience"],
  ["certified certification certifications credential credentials qualified accredited formal degree", "capability statement certification"],
  ["clients client customers references reference results proof prove real evidence", "capability statement case evidence past work"],
  ["instead hire hiring msp freelancer freelancers cheaper engineers in-house inhouse vanta drata zapier make option options alternative alternatives recommend ourselves myself yourself full-time", "ways get technology work done"],
  ["website websites web site store app apps portal build", "custom software"],
  ["aws cloud migration migrate migrating server servers moving move", "cloud devops modernization migration"],
  ["bill bills paying spend", "cloud bills"],
  ["soc hipaa pci compliant compliance audit audited iso", "security readiness disclosure"],
  ["patient patients health medical baa hipaa therapy clinic dental", "business associate agreement"],
  ["taxes tax bookkeeping lawyer lease legal contract", "services ways get work done"],
  ["repair repairs repaired cracked shattered broke battery", "where else get help repair shops"],
  ["project step steps process phases runs run", "project runs"],
  ["call book booking email reach bug broken button", "contact"],
  ["1neon account project", "1neon help"],
  ["tutoring tutor tutors learn lessons", "bright"],
  ["password passwords mfa multi-factor two-factor 2fa sign-in login", "password manager multi-factor security baseline"],
  ["backup backups restore", "backups trust"],
  ["guarantee guaranteed promise warranty", "service agreement mission promise"],
  ["ai chatgpt copilot assistant assistants", "ai tools work"],
];
const ALSO = {};
for (const [said, pages] of SUBJECTS) for (const w of said.split(" ")) (ALSO[w] ??= []).push(...pages.split(" "));

// A word's stem, crudely: plural and common verb endings go, then a final "e", so "prices" meets "price"
// and "moving" meets "move"
function stem(word) {
  if (word.length <= 3 || /\d/.test(word)) return word;
  return word
    .replace(/ies$/, "y")
    .replace(/(ss|x|ch|sh)es$/, "$1")
    .replace(/([^su])s$/, "$1")
    .replace(/(ing|ed)$/, "")
    .replace(/([^aeiouls])\1$/, "$1")
    .replace(/e$/, "");
}

/** The searchable words of a text: lowercase, stemmed, without the common ones. */
export function words(text) {
  return (text.toLowerCase().match(/[a-z0-9][a-z0-9'’-]*[a-z0-9]|[a-z0-9]/g) ?? [])
    .map((w) => w.replace(/['’]s$/, "").replace(/['’]/g, ""))
    .filter((w) => !STOP.has(w))
    .map(stem);
}

// A visitor's words with the pages' words for the same things, as stems, each once
function queryWords(text, expand = true) {
  const out = new Set();
  for (const raw of text.toLowerCase().match(/[a-z0-9][a-z0-9'’-]*[a-z0-9]|[a-z0-9]/g) ?? []) {
    const w = raw.replace(/['’]s$/, "").replace(/['’]/g, "");
    if (!STOP.has(w)) out.add(stem(w));
    if (expand) for (const more of ALSO[w] ?? []) out.add(stem(more));
  }
  return [...out];
}

// Field weights, BM25F style: a word in the title says more about a page than one in its body
const WEIGHT = { title: 6, headings: 3, body: 1 };
const K1 = 1.2;
const B = 0.75;

// A page in parts: its opening (title, summary, first words) and each "## " section. A long page such as
// the service agreement answers many questions a little; scoring its parts apart and keeping the best one
// stops length from winning, and each part carries the page's title so it still says what page it is from
function parts(page) {
  const [head, ...sections] = page.text.split(/\n(?=## )/);
  const title = `${head.split("\n")[0]} ${page.name.replace(/^(corpus|repo)-|\.md$/g, "").replaceAll("-", " ")}`.replace(/\(https?:[^)]*\)/g, "");
  return [head, ...sections].map((text) => ({ title, heading: /^## /.test(text) ? text.split("\n")[0] : "", text }));
}

// One part's weighted word counts
function counts(part, weight) {
  const tf = new Map();
  let length = 0;
  for (const [field, text] of [["title", part.title], ["headings", part.heading], ["body", part.text]]) {
    if (!weight[field]) continue;
    for (const w of words(text)) {
      tf.set(w, (tf.get(w) ?? 0) + weight[field]);
      length += weight[field];
    }
  }
  return { tf, length };
}

/**
 * Builds the index once for a set of pages ({ name, text }). `weight` and `whole` are for measuring
 * (whole scores each page as one piece); the defaults are what serves.
 */
export function buildIndex(pages, weight = WEIGHT, whole = false) {
  const docs = pages.flatMap((page, i) => (whole ? [{ title: "", heading: "", text: page.text }] : parts(page)).map((part) => ({ ...counts(part, weight), page: i })));
  const df = new Map();
  for (const { tf } of docs) for (const w of tf.keys()) df.set(w, (df.get(w) ?? 0) + 1);
  const average = docs.reduce((sum, d) => sum + d.length, 0) / Math.max(1, docs.length);
  return { pages, docs, df, average };
}

/**
 * Every page with its score for the visitor's words, best first: the BM25 score of its best part.
 * Pages that share none of the words score 0 and keep their authority order at the end.
 */
export function rank(index, question, { expand = true } = {}) {
  const query = queryWords(question, expand);
  const n = index.docs.length;
  const best = index.pages.map(() => 0);
  for (const { tf, length, page } of index.docs) {
    let score = 0;
    for (const w of query) {
      const f = tf.get(w);
      if (!f) continue;
      const idf = Math.log(1 + (n - index.df.get(w) + 0.5) / (index.df.get(w) + 0.5));
      score += (idf * f * (K1 + 1)) / (f + K1 * (1 - B + (B * length) / index.average));
    }
    if (score > best[page]) best[page] = score;
  }
  return index.pages.map((page, i) => ({ name: page.name, score: best[i], i })).sort((a, b) => b.score - a.score || a.i - b.i);
}

// What the visitor is asking about: the latest message, and the one before it for a follow-up
// ("how long would that take?") that names nothing by itself
export function asked(messages) {
  const said = messages.filter((m) => m.role === "user").map((m) => m.content);
  return said.slice(-2).join("\n");
}

// Pages carried whatever the question: what neon1 does, how it prices and works, how to reach it,
// who it is, and the common questions. Most questions about neon1 are answered by one of these, and
// a question in plain words ("what do you guys do?") shares no words with any page
export const ALWAYS = [
  "corpus-services.md",
  "corpus-company-pricing.md",
  "corpus-company-contact.md",
  "corpus-company-about.md",
  "corpus-faq-working-with-neon1.md",
  "corpus-ways-to-engage.md",
  "corpus-company-capabilities.md",
];

// English letters make up most of a question this can rank. Other languages share few words with the
// pages, so they get every page
const rankable = (question) => (question.match(/[a-z]/gi) ?? []).length >= 0.6 * question.replace(/\s/g, "").length && !/[¿¡ñáéíóúàèùçâêîôû]/i.test(question);

export const SOURCES = process.env.NEO_SOURCES ?? "top:8";

/**
 * The pages for one question, in the order they go into the prompt. "all": every page, as given.
 * "ranked": every page, best fit last. "top:N": the pages always carried and the N best fits, best
 * last; a question that can't be ranked (another language, no shared words) gets every page.
 */
export function select(index, messages, mode = SOURCES) {
  const pages = index.pages;
  if (mode === "all") return pages;
  const question = asked(messages);
  const order = rank(index, question);
  if (!rankable(question) || order[0].score === 0) return pages;
  const byName = new Map(pages.map((p) => [p.name, p]));
  const top = /^top:(\d+)$/.exec(mode);
  if (!top) return order.toReversed().map((r) => byName.get(r.name));
  const best = order.filter((r) => r.score > 0 && !ALWAYS.includes(r.name)).slice(0, Number(top[1]));
  return [...ALWAYS.filter((name) => byName.has(name)), ...best.toReversed().map((r) => r.name)].map((name) => byName.get(name));
}

/** The SOURCES text for these pages: each trimmed, with a rule between, as loadCorpus joins them. */
export const joined = (pages) => pages.map((p) => p.text.trim()).join("\n\n---\n\n");
