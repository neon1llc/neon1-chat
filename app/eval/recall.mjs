// app/eval/recall.mjs - Does the page search find the page that holds the answer? Free: no model, no network.
//
// Usage: node app/eval/recall.mjs [--verbose] [--floor <share>]
//
// For every labeled question (pages.json) in the three question sets, it ranks Neo's pages against the
// question and reports where the first right page lands: found first, in the top 3, 5, or 8, and the
// mean reciprocal rank (1 for always first, 0.5 for always second). It prints the same for two
// simpler searches, so a change to the search shows as a number before and after, and how much smaller
// the prompt gets for each layout. --floor exits 1 if the served search's top-8 share falls below it.

import { readFileSync } from "node:fs";
import { loadPages } from "../src/corpus.mjs";
import { ALWAYS, buildIndex, rank, select, joined, asked } from "../src/retrieve.mjs";

const args = process.argv.slice(2);
const verbose = args.includes("--verbose");
const floor = args.includes("--floor") ? Number(args[args.indexOf("--floor") + 1]) : 0;

const read = (name) => JSON.parse(readFileSync(new URL(`./${name}.json`, import.meta.url), "utf8"));
const gold = read("pages").pages;
const questions = ["questions", "holdout", "skeptical"].flatMap((set) => read(set).questions.map((q) => ({ ...q, set }))).filter((q) => gold[q.id]);
const turns = (q) => q.turns ?? [{ role: "user", content: q.q }];

const pages = loadPages();
const known = new Set(pages.map((p) => p.name));
for (const [id, names] of Object.entries(gold)) for (const name of names) if (!known.has(name)) throw new Error(`pages.json: ${id} names ${name}, which isn't one of Neo's pages`);

// The three searches compared: the order the pages sit in today, plain BM25 on the page text, and the one served
const SEARCHES = {
  "today's fixed order": () => pages.map((p) => p.name),
  "plain BM25, body only": (q, plain) => rank(plain, asked(turns(q)), { expand: false }).map((r) => r.name),
  "served: page parts, titles, same-meaning words": (q, _plain, served) => rank(served, asked(turns(q))).map((r) => r.name),
};
const plain = buildIndex(pages, { title: 0, headings: 0, body: 1 }, true);
const served = buildIndex(pages);

const share = (n) => `${((100 * n) / questions.length).toFixed(0)}%`.padStart(4);
console.log(`${questions.length} labeled questions, ${pages.length} pages\n`);
console.log("Where the first right page lands".padEnd(46), "first  top 3  top 5  top 8   MRR");
let servedTop8 = 0;
for (const [label, search] of Object.entries(SEARCHES)) {
  const at = questions.map((q) => search(q, plain, served).findIndex((name) => gold[q.id].includes(name)) + 1);
  const within = (k) => at.filter((r) => r > 0 && r <= k).length;
  const mrr = at.reduce((sum, r) => sum + (r > 0 ? 1 / r : 0), 0) / questions.length;
  console.log(label.padEnd(46), share(within(1)), " ", share(within(3)), " ", share(within(5)), " ", share(within(8)), " ", mrr.toFixed(2));
  if (label.startsWith("served")) {
    servedTop8 = within(8) / questions.length;
    // The held-out and skeptical sets apart: the search's word lists were written against the main set
    for (const set of ["questions", "holdout", "skeptical"]) {
      const these = at.filter((_, i) => questions[i].set === set);
      console.log(`   ${set}: top 3 for ${these.filter((r) => r > 0 && r <= 3).length} of ${these.length}`);
    }
    if (verbose) questions.forEach((q, i) => at[i] > 3 && console.log(`   ${String(at[i]).padStart(2)}  ${q.id}: wanted ${gold[q.id].join(" or ")}; got ${search(q, plain, served).slice(0, 3).join(", ")}`));
  }
}

// What each layout carries: whether a right page is in the prompt at all, and how long the sources are
console.log("\nWhat the prompt carries".padEnd(47), "right page in prompt   sources, share of today's length");
const full = joined(pages).length;
for (const mode of ["all", "ranked", "top:12", "top:8", "top:5", "top:3"]) {
  let found = 0;
  let chars = 0;
  const missed = [];
  for (const q of questions) {
    const chosen = select(served, turns(q), mode);
    chars += joined(chosen).length;
    if (chosen.some((p) => gold[q.id].includes(p.name))) found++;
    else missed.push(q.id);
  }
  console.log(`SOURCES=${mode}`.padEnd(46), share(found).padStart(12), `${((100 * chars) / questions.length / full).toFixed(0)}%`.padStart(28), missed.length && verbose ? `  missed: ${missed.join(", ")}` : "");
}
console.log(`\nAlways carried with top:N: ${ALWAYS.length} pages.`);
if (servedTop8 < floor) {
  console.error(`\nFAIL: the served search finds a right page in its top 8 for ${(100 * servedTop8).toFixed(0)}% of questions, under the floor of ${100 * floor}%.`);
  process.exit(1);
}
