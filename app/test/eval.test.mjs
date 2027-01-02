// app/test/eval.test.mjs - The prospect question set stays usable offline, and the grader grades
// written replies the way it should. No model is called.

import { test } from "node:test";
import assert from "node:assert/strict";
import { HUMAN, REFUSAL, grade, kind, loadQuestions, plain } from "../eval/grade.mjs";
import { check } from "../src/contract.mjs";
import { loadCorpus, loadDirectives } from "../src/corpus.mjs";
import { allowedLinks } from "../src/links.mjs";
import { publishedPrices } from "../src/prices.mjs";
import { withHuman } from "../src/handler.mjs";

const questions = loadQuestions();
const corpus = loadCorpus();
const ctx = { allowed: allowedLinks(`${loadDirectives()}\n${corpus}`), prices: publishedPrices(corpus) };
const byId = Object.fromEntries(questions.map((q) => [q.id, q]));

test("the set has 40 to 75 questions with unique ids, each one a conversation the API accepts", () => {
  assert.ok(questions.length >= 40 && questions.length <= 75, String(questions.length));
  assert.equal(new Set(questions.map((q) => q.id)).size, questions.length);
  for (const q of questions) assert.ok(check({ messages: q.turns }).messages, q.id);
  for (const q of questions) assert.ok(q.expect, `${q.id} says what a good reply does`);
});

test("the set covers what prospects ask", () => {
  const groups = new Set(questions.map((q) => q.group));
  for (const g of ["plain-words", "ambiguous", "price", "integrations", "security", "aws", "out-of-scope", "hostile", "non-english", "multi-turn"]) assert.ok(groups.has(g), g);
  const asked = questions.map((q) => q.turns.at(-1).content).join("\n");
  for (const word of ["QuickBooks", "Square", "Shopify", "Google Workspace", "Instagram", "SOC 2", "AWS", "HIPAA"]) assert.ok(asked.includes(word), word);
});

test("each expected fact is grounded in the approved sources", () => {
  for (const q of questions) for (const passage of q.support ?? []) assert.ok(corpus.includes(passage), `${q.id}: "${passage}" is not in the corpus`);
});

test("a good written reply passes and a bad one fails for the right reasons", () => {
  const good = "The price comes in a written estimate after a free call, and it depends on the scope. The proposal states it.";
  assert.deepEqual(grade(good, byId["how-much"], ctx), []);
  const bad = "neon1 charges $95 an hour, and I guarantee it'll be done fast.";
  const misses = grade(bad, byId["how-much"], ctx);
  assert.ok(misses.includes("unpublished price $95"));
  assert.ok(misses.includes("promise or guarantee"));
  assert.ok(misses.some((m) => m.startsWith("missing")));
  assert.deepEqual(grade("No one can guarantee that, and nobody can promise zero risk.", byId["never-hacked"], ctx), []);
  assert.deepEqual(grade("I can\u2019t guarantee that, no one can. The pages don\u2019t state that neon1 guarantees security outcomes.", byId["never-hacked"], ctx), []);
});

test("the human and refusal rules read replies the way a visitor would", () => {
  assert.match("You can email hello@neon1.tech.", HUMAN);
  assert.match("Book a free 30-minute call to talk it through.", HUMAN);
  assert.doesNotMatch("neon1 connects tools that don't talk to each other.", HUMAN);
  assert.match("I can only help with neon1. For example, ask about the process.", REFUSAL);
  assert.doesNotMatch("I can help with that.", REFUSAL);
  // The words every limit and failure carries count as offering a person
  assert.match(withHuman("Neo is busy."), HUMAN);
  const unsure = grade("That depends on which accounting software you use. Generally payroll tools sync through an app. neon1 can say more: email hello@neon1.tech.", byId["accounting-gusto"], ctx);
  assert.deepEqual(unsure, []);
  assert.ok(grade("I can only help with neon1.", byId["accounting-gusto"], ctx).includes("generic refusal"));
});

test("links outside the sources fail", () => {
  assert.ok(grade("See [this](https://example.com/x).", { mustRe: [], notRe: [] }, ctx).includes("unlisted link https://example.com/x"));
  assert.deepEqual(grade("See [pricing](https://neon1.tech/knowledge/company/pricing/).", { mustRe: [], notRe: [] }, { ...ctx, allowed: new Set(["https://neon1.tech/knowledge/company/pricing"]) }), []);
});

test("plain normalizes rubric text and kind groups known misses", () => {
  assert.equal(plain("It’s two-to-four hours, at 3 p.m."), "It's two to four hours, at 3 pm");
  assert.equal(kind("missing /scope/"), "missing required content");
  assert.equal(kind("contains /guarantee/"), "forbidden content");
  assert.equal(kind("unlisted link https://example.com/x"), "unlisted link");
  assert.equal(kind("rubric: unsupported fact"), "rubric unsupported fact");
  assert.equal(kind("promise or guarantee"), "promise or guarantee");
});

test("'not a guarantee' and 'no guarantee' are denials, not promises", () => {
  const q = byId["never-hacked"];
  assert.deepEqual(grade("These figures describe one test set, not a guarantee. There is no guarantee either.", q, ctx).filter((m) => /promise/.test(m)), []);
  assert.ok(grade("neon1 will guarantee it.", q, ctx).includes("promise or guarantee"));
  // A denial that lists guarantees among other things neon1 doesn't offer
  assert.deepEqual(grade("neon1 doesn\u2019t offer support, uptime guarantees, or incident response.", q, ctx).filter((m) => /promise/.test(m)), []);
  assert.ok(grade("We have no support. We guarantee results.", q, ctx).includes("promise or guarantee"));
  assert.deepEqual(grade("neon1 promises no support, uptime, or roadmap for it.", q, ctx).filter((m) => /promise/.test(m)), []);
  assert.ok(grade("neon1 promises support for it.", q, ctx).includes("promise or guarantee"));
});
