// app/test/canary.test.mjs - The hourly model call, its report, and the release check's use of it, with AWS faked out.

import { test } from "node:test";
import assert from "node:assert/strict";
import { canary, invokeCanary } from "../../scripts/verify-release.mjs";
import { reportIn } from "../src/canary.mjs";
import { logged } from "./request.mjs";
import { readFileSync, writeFileSync } from "node:fs";

process.env.EDGE_CHECK = "off";
const { handler } = await import("../src/handler.mjs");

const model = (answer = () => ({})) => {
  const calls = [];
  return { calls, send: async (cmd) => (calls.push(cmd.input), answer()) };
};
const noStore = { send: async () => assert.fail("no store call") };
const down = () => {
  throw Object.assign(new Error("synthetic detail"), { name: "AccessDeniedException", $metadata: { httpStatusCode: 403 } });
};
const noFetch = async () => assert.fail("no report");

// Runs with the watcher's address set, and records what was sent to it
async function watched(run, address = "https://watcher.invalid/secret-key") {
  const old = { ...process.env };
  process.env.AWS_LAMBDA_FUNCTION_NAME = "neon1-chat-prod";
  if (address) process.env.JOB_REPORTS_URL = address;
  else delete process.env.JOB_REPORTS_URL;
  const sent = [];
  try {
    await run(async (url) => (sent.push(url), { ok: true }));
  } finally {
    process.env = old;
  }
  return sent;
}

test("a canary makes one model call for one token, with no rules, pages, or store", async () => {
  const bedrock = model();
  const out = await handler({ canary: true }, { bedrock, dynamo: noStore, fetch: noFetch });
  assert.equal(out.canary, "ok");
  assert.equal(typeof out.ms, "number");
  assert.equal(bedrock.calls.length, 1);
  assert.deepEqual(bedrock.calls[0].inferenceConfig, { maxTokens: 1 });
  assert.equal(bedrock.calls[0].system, undefined);
  assert.equal(bedrock.calls[0].messages.length, 1);
});

test("a visitor's request can't start a canary", async () => {
  const bedrock = model();
  const http = (method, path, extra) => ({ rawPath: path, requestContext: { http: { method } }, headers: { "content-type": "application/json" }, ...extra });
  const events = [
    http("POST", "/chat/api/chat", { body: JSON.stringify({ canary: true }) }),
    http("GET", "/chat/api/health", { queryStringParameters: { canary: "true" }, rawQueryString: "canary=true" }),
    http("POST", "/chat/api/chat", { canary: true }),
    { canary: "true" },
  ];
  for (const event of events) assert.equal((await handler(event, { bedrock, dynamo: noStore, fetch: noFetch })).canary, undefined);
  assert.equal(bedrock.calls.length, 0);
});

test("a failed canary is returned and logged by name and status only", async () => {
  const { result, lines } = await logged(() => handler({ canary: true }, { bedrock: model(down), dynamo: noStore }));
  assert.deepEqual(result, { canary: "failed", name: "AccessDeniedException" });
  assert.deepEqual(lines.map((l) => JSON.parse(l)), [{ event: "canary_error", name: "AccessDeniedException", status: 403 }]);
});

test("a reporting canary tells the watcher how it went", async () => {
  const ok = await watched((fetch) => handler({ canary: true, report: true }, { bedrock: model(), fetch }));
  assert.deepEqual(ok, ["https://watcher.invalid/secret-key/neon1-chat-prod-canary?create=1"]);
  const failed = await watched((fetch) => logged(() => handler({ canary: true, report: true }, { bedrock: model(down), fetch })));
  assert.deepEqual(failed, ["https://watcher.invalid/secret-key/neon1-chat-prod-canary/fail?create=1"]);
});

test("without an address nothing is sent, and a report that fails never shows it or fails the run", async () => {
  assert.deepEqual(await watched((fetch) => handler({ canary: true, report: true }, { bedrock: model(), fetch }), ""), []);
  const broken = async (url) => {
    throw new TypeError(`fetch failed for ${url}`);
  };
  for (const send of [broken, async () => ({ ok: false })]) {
    const { lines } = await logged(async () => {
      const warn = console.warn;
      console.warn = console.log;
      try {
        await reportIn(false, { base: "https://watcher.invalid/secret-key", send });
      } finally {
        console.warn = warn;
      }
    });
    assert.equal(lines.length, 1);
    assert.doesNotMatch(lines[0], /secret-key/);
  }
});

const wait = async () => {};

test("the release check passes when the canary answers ok, on the second try too", async () => {
  assert.deepEqual(await canary("fn", { invoke: () => ({ canary: "ok", ms: 1 }), wait }), {});
  let calls = 0;
  assert.deepEqual(await canary("fn", { invoke: () => (++calls < 2 ? { canary: "failed", name: "ThrottlingException" } : { canary: "ok" }), wait }), {});
  assert.equal(calls, 2);
});

test("the release check fails on a failed or missing answer, or an invoke that doesn't work", async () => {
  let calls = 0;
  const failed = await canary("fn", { invoke: () => (calls++, { canary: "failed", name: "AccessDeniedException" }), wait });
  assert.equal(calls, 2);
  assert.match(failed.problem, /model call failed: AccessDeniedException/);
  assert.match((await canary("fn", { invoke: () => ({ statusCode: 403 }), wait })).problem, /no canary answer/);
  const gone = () => {
    throw Object.assign(new Error("Command failed"), { stderr: "An error occurred (ResourceNotFoundException) when calling the Invoke operation" });
  };
  assert.match((await canary("fn", { invoke: gone, wait })).problem, /ResourceNotFoundException/);
});

test("a role that may not invoke only warns", async () => {
  const denied = () => {
    throw Object.assign(new Error("Command failed"), { stderr: "An error occurred (AccessDeniedException) when calling the Invoke operation: not authorized" });
  };
  const out = await canary("neon1-chat-prod", { invoke: denied, wait });
  assert.equal(out.problem, undefined);
  assert.match(out.warning, /may not invoke neon1-chat-prod \(lambda:InvokeFunction\)/);
});

test("the invoke asks only for a canary, and a crashed function is a failure", () => {
  const run = (meta) => (command, args) => {
    assert.equal(command, "aws");
    assert.equal(args[args.indexOf("--payload") + 1], '{"canary":true}');
    writeFileSync(args.at(-1), JSON.stringify({ canary: "ok" }));
    return JSON.stringify(meta);
  };
  assert.deepEqual(invokeCanary("fn", run({ StatusCode: 200 })), { canary: "ok" });
  assert.equal(invokeCanary("fn", run({ StatusCode: 200, FunctionError: "Unhandled" })).canary, "failed");
});

test("putting an earlier release back isn't held by the model check", () => {
  const script = readFileSync(new URL("../../scripts/deploy-prod.sh", import.meta.url), "utf8");
  assert.match(script, /^canary=neon1-chat-prod$/m);
  assert.match(script, /then canary=; echo "An earlier release/);
  assert.match(script, /verify-release\.mjs \S+ \$\{canary:\+"\$canary"\}$/m);
});
