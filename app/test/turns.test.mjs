// app/test/turns.test.mjs - Earlier replies are Neo's own or aren't passed on.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ownTurns, sign, UNKNOWN_TURN } from "../src/turns.mjs";

const turns = (reply) => [{ role: "user", content: "q" }, { role: "assistant", content: reply }, { role: "user", content: "more" }];

test("a signed reply is kept, and any other keeps only its place", () => {
  const sent = turns("Hello.");
  sent[1].sig = sign("Hello. ", "s");
  assert.equal(ownTurns(turns("Hello."), sent, "s")[1].content, "Hello.");
  for (const bad of [turns("Hello."), [sent[0], { ...sent[1], sig: "x" }, sent[2]]]) assert.equal(ownTurns(turns("Hello."), bad, "s")[1].content, UNKNOWN_TURN);
  assert.equal(ownTurns(turns("Changed."), sent, "s")[1].content, UNKNOWN_TURN);
  assert.equal(ownTurns(turns("Changed."), sent, "s")[2].content, "more");
});

test("with no secret, as in a local run, nothing is signed or replaced", () => {
  assert.equal(sign("Hello.", ""), undefined);
  assert.equal(ownTurns(turns("Hi."), turns("Hi."), "")[1].content, "Hi.");
});
