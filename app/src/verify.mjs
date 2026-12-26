// app/src/verify.mjs - The private human check (neon1-verify), where VERIFY_FUNCTION names it. It takes the
// place of the Turnstile check: a challenge per question, with a puzzle only when the sender looks automated.

/** One call to the function. `op` goes last, so nothing a page sent can name the operation */
export function lambdaVerifier(fn) {
  let client;
  return async (op, input, signal) => {
    const { InvokeCommand, LambdaClient } = await import("@aws-sdk/client-lambda");
    client ??= new LambdaClient({ maxAttempts: 1 });
    let out;
    try {
      out = await client.send(new InvokeCommand({ FunctionName: fn, Payload: Buffer.from(JSON.stringify({ ...input, op })) }), { abortSignal: signal });
    } catch (err) {
      // Every copy of the function is taken, as in a flood: "busy", never an outage that goes unchecked
      if (err?.name === "TooManyRequestsException") return { ok: false, reason: "busy" };
      throw err;
    }
    if (out.FunctionError) throw Object.assign(new Error("verify failed"), { name: "VerifyError" });
    return JSON.parse(Buffer.from(out.Payload).toString());
  };
}

/** Only the fields a page may set on its answer, each of the right shape */
export function answerFields(v) {
  if (!v || typeof v !== "object") return undefined;
  const text = (x) => (typeof x === "string" && x.length <= 64 ? x : undefined);
  const s = v.signals;
  return {
    id: text(v.id),
    nonce: text(v.nonce),
    ...(Number.isInteger(v.answer) && { answer: v.answer }),
    ...(s && typeof s === "object" && { signals: { keys: Number(s.keys) || 0, pointers: Number(s.pointers) || 0, touches: Number(s.touches) || 0, webdriver: s.webdriver === true } }),
    ...(v.monitoring === false && { monitoring: false }),
  };
}
