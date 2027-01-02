// app/test/sentences.test.mjs - Removes selected sentences without leaving loose ends.

import { test } from "node:test";
import assert from "node:assert/strict";
import { dropSentences, dropTrailingLeadIn } from "../src/sentences.mjs";

test("selected sentences are removed while other sentences and abbreviations remain", () => {
  const text = "U.S. teams can start today. The package costs $900. A call explains the options.";
  assert.equal(
    dropSentences(text, (sentence) => sentence.includes("$900")),
    "U.S. teams can start today. A call explains the options.",
  );
});

test("a lead-in disappears when its only following detail is removed", () => {
  assert.equal(
    dropSentences("Typical prices are:\n\nThe project costs $900.", (line) => line.includes("$900")),
    "",
  );
});

test("a lead-in stays when a list still follows it", () => {
  assert.equal(
    dropSentences("Options include:\n- $900 setup\n- A free first call", (line) => line.includes("$900")),
    "Options include:\n- A free first call",
  );
});

test("trailing lead-ins and empty bullets are removed without dropping earlier text", () => {
  assert.equal(dropTrailingLeadIn("We can help.\n\nTypical options are:\n-"), "We can help.");
});
