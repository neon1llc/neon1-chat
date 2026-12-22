// app/src/meter.mjs - One metered, never billed line per answered question, in the shared credits ledger.
//
// Neo is free and public, so nobody is charged for it. The same ledger that holds Trin's and
// Bright's at-cost credit also holds what Neo spends, so the admin's AI spend card shows its exact
// share instead of guessing it from Bedrock's bill. The line moves no balance: kind "meter",
// micro 0, the cost in ref.cost. The item shape is neon1-app-core's packages/credits KvCreditStore
// (CREDITS#<sub> / E#<id>, month index CMONTH#<yyyy-mm>); its test pins that a meter line changes
// no balance and no report. Nothing here names a visitor: the account is the fixed "neo".

import { PutItemCommand } from "@aws-sdk/client-dynamodb";
import { randomUUID } from "node:crypto";

// Micro-dollars (millionths of a dollar) per million tokens, Bedrock's list price. Bumped with PRICE_VERSION
export const PRICE_VERSION = "2026-12-22";
export const PRICES = {
  "qwen.qwen3-next-80b-a3b": { input: 140_000, output: 1_200_000 },
};

// Lambda, DynamoDB writes and logs for one call, the same share the ledger gives every call
export const INFRA_PER_CALL = 25;

// Rounds up each part, so the ledger never undercounts what Bedrock bills. Null without a price
export function costOf(model, inputTokens, outputTokens) {
  const price = PRICES[model];
  if (!price) return null;
  const bedrock = Math.ceil((inputTokens * price.input) / 1_000_000) + Math.ceil((outputTokens * price.output) / 1_000_000);
  return { bedrock, infra: INFRA_PER_CALL, total: bedrock + INFRA_PER_CALL };
}

const S = (value) => ({ S: String(value) });
const N = (value) => ({ N: String(value) });

// The DynamoDB item for one answered question, or null when the model reported no token counts
export function meterItem({ id, model, usage, at = new Date() }) {
  const inputTokens = Number(usage?.inputTokens);
  const outputTokens = Number(usage?.outputTokens ?? 0);
  if (!Number.isFinite(inputTokens) || inputTokens < 0 || !Number.isFinite(outputTokens) || outputTokens < 0) return null;
  const when = at.toISOString();
  const month = when.slice(0, 7);
  const entryId = `meter:${id}`;
  const cost = costOf(model, inputTokens, outputTokens);
  return {
    pk: S("CREDITS#neo"),
    sk: S(`E#${entryId}`),
    gsi1pk: S(`CMONTH#${month}`),
    gsi1sk: S(`${when}#${entryId}`),
    id: S(entryId),
    sub: S("neo"),
    kind: S("meter"),
    bucket: S("free"),
    micro: N(0),
    at: S(when),
    month: S(month),
    ref: {
      M: {
        feature: S("neo"),
        gen: S(id),
        model: S(model),
        inputTokens: N(inputTokens),
        outputTokens: N(outputTokens),
        ...(cost ? { bedrock: N(cost.bedrock), infra: N(cost.infra), cost: N(cost.total) } : {}),
        priceVersion: S(PRICE_VERSION),
      },
    },
  };
}

/**
 * Appends the line once per question (a retry with the same id writes nothing). No table
 * configured means no metering. The caller treats any failure as non-fatal: the visitor already
 * has the answer.
 */
export async function recordUse(client, table, { id = randomUUID(), model, usage, signal, at } = {}) {
  if (!table) return false;
  const item = meterItem({ id, model, usage, at });
  if (!item) return false;
  try {
    await client.send(new PutItemCommand({ TableName: table, Item: item, ConditionExpression: "attribute_not_exists(pk)" }), { abortSignal: signal });
    return true;
  } catch (err) {
    if (err?.name === "ConditionalCheckFailedException") return false;
    throw err;
  }
}
