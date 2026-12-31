// app/src/canary.mjs - The smallest model call that proves Neo can still reach its model, and word of it to the outside watcher.
//
// Apart from chat.mjs: it sends no rules, pages, or visitor's words, writes to no store, and counts against no cap.

import { BedrockRuntimeClient, ConverseCommand } from "@aws-sdk/client-bedrock-runtime";
import { MODEL_ID } from "./chat.mjs";

export const CANARY_MS = 10_000;

// The same client settings as chat.mjs
const CLIENT = { maxAttempts: 2, requestHandler: { connectionTimeout: 2000 } };

let defaultClient;

// Rejects when the model can't be reached; one token of its answer is enough, and it isn't read
export async function ping({ client, signal = AbortSignal.timeout(CANARY_MS) } = {}) {
  client ??= defaultClient ??= new BedrockRuntimeClient(CLIENT);
  await client.send(new ConverseCommand({ modelId: MODEL_ID, messages: [{ role: "user", content: [{ text: "Hi" }] }], inferenceConfig: { maxTokens: 1 } }), { abortSignal: signal });
}

/**
 * An empty request to `<JOB_REPORTS_URL>/<function name>-canary`, with /fail when the call failed: no body, names, or counts.
 * Without the address it does nothing. It never fails the run
 */
export async function reportIn(failed, { base = process.env.JOB_REPORTS_URL, send = fetch } = {}) {
  if (!base) return;
  const name = `${process.env.AWS_LAMBDA_FUNCTION_NAME ?? "neon1-chat"}-canary`;
  try {
    const answer = await send(`${base}/${name}${failed ? "/fail" : ""}?create=1`, { signal: AbortSignal.timeout(5000) });
    if (!answer.ok) throw new Error("refused");
  } catch (error) {
    // The address is a key, so only the error's class is written
    console.warn(JSON.stringify({ event: "canary_report_error", name: error?.name ?? "Error" }));
  }
}
