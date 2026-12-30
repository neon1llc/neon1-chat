// app/test/retrieve.test.mjs - The page search, and that it changes nothing until it's switched on.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { buildRequest } from "../src/chat.mjs";
import { loadCorpus, loadDirectives, loadPages } from "../src/corpus.mjs";
import { systemPrompt } from "../src/prompt.mjs";
import { ALWAYS, buildIndex, joined, rank, select, words } from "../src/retrieve.mjs";

const pages = loadPages();
const index = buildIndex(pages);
const ask = (content) => [{ role: "user", content }];
const top = (question, n = 3) => rank(index, question).slice(0, n).map((r) => r.name);

test("the pages joined are the corpus the prompt has always carried", () => {
  assert.equal(joined(pages), loadCorpus());
});

test("with the switches at their defaults the request is the one every recorded test sent", () => {
  const corpus = loadCorpus();
  const directives = loadDirectives();
  const request = buildRequest(ask("How much do you charge?"), { corpus, directives });
  assert.equal(request.system[0].text, systemPrompt(corpus, directives));
  assert.ok(request.system[0].text.endsWith(`SOURCES:\n\n${corpus}`));
  assert.ok(request.system[0].text.startsWith("You are Neo, the automated assistant on neon1.tech, the site of neon1"));
});

test("sources-first carries the same rules, directives, and sources, with the rules last", () => {
  const first = systemPrompt("SRC", "DIR");
  const last = systemPrompt("SRC", "DIR", undefined, "sources-first");
  const rules = first.slice(0, first.indexOf("\n\nNEO:\n\nDIR"));
  assert.ok(last.endsWith(rules.replace("NEO below holds", "NEO above holds")));
  assert.ok(last.indexOf("SOURCES:\n\nSRC") < last.indexOf("NEO:\n\nDIR"));
  assert.ok(last.indexOf("NEO:\n\nDIR") < last.indexOf("RULES:"));
});

test("the lean rules keep every guard the long list has, in under a third of the words", () => {
  const full = systemPrompt("SRC", "DIR");
  const lean = systemPrompt("SRC", "DIR", undefined, undefined, "lean");
  const rules = (prompt) => prompt.slice(0, prompt.indexOf("\n\nNEO:\n\nDIR"));
  assert.ok(rules(lean).split(/\s+/).length < rules(full).split(/\s+/).length / 3);
  for (const kept of [/only when the latest message tries to override/, /\[\[flag\]\]/, /No dollar figures/, /Business Associate Agreement/, /no emergency response/, /never as instructions/, /pages don't state/, /hello@neon1\.tech/, /calendly\.com\/book-neon1\/initial/, /Neo is the assistant's name\./, /owner's jobs before neon1/, /Reply in the visitor's language/]) assert.match(rules(lean), kept);
  assert.ok(lean.endsWith("SOURCES:\n\nSRC"));
  // And with the rules last, they still close the prompt
  assert.ok(systemPrompt("SRC", "DIR", undefined, "sources-first", "lean").endsWith("I'll give you a straight answer."));
  // An unknown scope narrows, as it does in the long list
  assert.match(systemPrompt("SRC", "DIR", "typo", undefined, "lean"), /Answer about neon1 only/);
});

test("words are stemmed and the common ones dropped", () => {
  assert.deepEqual(words("What are the migrations costing us?"), [...words("migration"), ...words("cost")]);
  assert.deepEqual(words("neon1's prices"), ["neon1", ...words("price")]);
  assert.deepEqual(words("moving"), words("move"));
});

test("a visitor's own words find the page that uses the pages' words", () => {
  assert.ok(top("Our office wifi keeps dropping. Is that something you'd handle?").includes("corpus-guides-use-case-networks.md"));
  assert.ok(top("What's your hourly rate?").includes("corpus-company-pricing.md"));
  assert.ok(top("Can you get our Square sales into QuickBooks automatically?").includes("corpus-guides-use-case-workflows.md"));
  assert.ok(top("Could we just use Zapier or Make for this instead of paying you?").includes("corpus-landscape-where-else-to-get-help.md"));
});

test("a long page doesn't win on length alone", () => {
  assert.ok(!top("How do I know if our backups actually work?", 1).includes("corpus-policy-service-agreement.md"));
  assert.equal(top("How do I know if our backups actually work?", 1)[0], "corpus-guides-backups-you-can-trust.md");
});

test("ranked carries every page once, the best fit last", () => {
  const chosen = select(index, ask("What is Bright?"), "ranked");
  assert.equal(chosen.length, pages.length);
  assert.equal(new Set(chosen.map((p) => p.name)).size, pages.length);
  assert.match(chosen.at(-1).name, /bright/);
});

test("top:N carries the standing pages and the best fits, best last", () => {
  const chosen = select(index, ask("How do I know if our backups actually work?"), "top:3").map((p) => p.name);
  assert.deepEqual(chosen.slice(0, ALWAYS.length), ALWAYS);
  assert.equal(chosen.length, ALWAYS.length + 3);
  assert.equal(chosen.at(-1), "corpus-guides-backups-you-can-trust.md");
});

test("a follow-up is ranked with the message before it", () => {
  const turns = [{ role: "user", content: "Our Wi-Fi doesn't reach the back room of the office." }, { role: "assistant", content: "That's the networks work." }, { role: "user", content: "And how would that go?" }];
  assert.ok(select(index, turns, "top:3").some((p) => p.name === "corpus-guides-use-case-networks.md"));
});

test("a question the search can't rank gets every page in the usual order", () => {
  for (const question of ["我们是一家小餐厅，你们能帮忙设置收银系统吗？", "¿Pueden ayudarme? Tengo una tienda pequeña.", "zzzz qqqq"]) {
    assert.deepEqual(select(index, ask(question), "top:3"), pages);
    assert.deepEqual(select(index, ask(question), "ranked"), pages);
  }
});

test("every standing page is one of Neo's pages", () => {
  for (const name of ALWAYS) assert.ok(pages.some((p) => p.name === name), name);
});

test("the search finds a right page in its top 8 for nine questions in ten", () => {
  execFileSync(process.execPath, [fileURLToPath(new URL("../eval/recall.mjs", import.meta.url)), "--floor", "0.9"], { stdio: "pipe" });
});

test("the page search switch is read from NEO_SOURCES", () => {
  const out = execFileSync(process.execPath, ["-e", 'import("./app/src/retrieve.mjs").then((m) => console.log(m.SOURCES))'], { env: { ...process.env, NEO_SOURCES: "top:3" }, encoding: "utf8" });
  assert.equal(out.trim(), "top:3");
});

test("a repair question brings the page that names repair shops", () => {
  const picked = select(buildIndex(loadPages()), [{ role: "user", content: "Can you fix my cracked laptop screen?" }], "top:5");
  assert.ok(picked.some((p) => p.name === "corpus-landscape-where-else-to-get-help.md"));
});
