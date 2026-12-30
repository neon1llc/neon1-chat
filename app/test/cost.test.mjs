// app/test/cost.test.mjs - What a test run says it cost, and when its cap stops it.

import { test } from "node:test";
import assert from "node:assert/strict";
import { dollarsFor, roomFor } from "../eval/cost.mjs";

test("an answer costs what its tokens do, and a guess stands in only when there are none", () => {
  assert.equal(dollarsFor("qwen.qwen3-next-80b-a3b", { inputTokens: 1_000_000, outputTokens: 1_000_000 }, 9).toFixed(2), "1.34");
  assert.equal(dollarsFor("us.anthropic.claude-sonnet-4-6", { inputTokens: 2_000, outputTokens: 400 }, 9).toFixed(4), "0.0132");
  assert.equal(dollarsFor("some.other-model", { inputTokens: 1, outputTokens: 1 }, 0.02), 0.02);
  assert.equal(dollarsFor("qwen.qwen3-next-80b-a3b", {}, 0.02), 0.02);
});

test("a cap refuses the question that would pass it", () => {
  assert.equal(roomFor(2.97, 0.02, 3), true);
  assert.equal(roomFor(2.99, 0.02, 3), false);
  assert.equal(roomFor(50, 1, 0), true);
});
