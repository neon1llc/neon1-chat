// app/eval/cost.mjs - What a test run cost, from the tokens Bedrock counted for each answer, and when to stop.

// Micro-dollars per million tokens: Neo's model at Bedrock's list price
const PRICES = { "qwen.qwen3-next-80b-a3b": { input: 140_000, output: 1_200_000 } };

// Claude's are for the US inference profile the judge calls
const JUDGES = { "us.anthropic.claude-sonnet-4-6": { input: 3_300_000, output: 16_500_000 } };

/** Dollars for one answer, or `fallback` when the model has no price here or the answer came without token counts */
export function dollarsFor(model, usage, fallback) {
  const price = PRICES[model] ?? JUDGES[model];
  const { inputTokens, outputTokens } = usage ?? {};
  if (!price || !Number.isFinite(inputTokens) || !Number.isFinite(outputTokens)) return fallback;
  return (inputTokens * price.input + outputTokens * price.output) / 1e12;
}

/** Is there room under `cap` dollars for one more question at `each`? No cap always has room */
export const roomFor = (spent, each, cap) => !cap || spent + each <= cap;
