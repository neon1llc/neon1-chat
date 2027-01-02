// scripts/verify-release.mjs - Check that the live function serves the build just deployed.
// Usage: node scripts/verify-release.mjs https://neon1.tech/chat/api/health [function name]
//
// The health check reports the source commit, the corpus digest, and the lockfile digest. This
// compares them with the checkout (GITHUB_SHA in CI) and retries for about a minute while the
// new function version takes over. A stale or mismatched identity fails the deploy job.
//
// With a function name, it then invokes that function's canary (app/src/canary.mjs) with the AWS CLI, since the job that
// holds AWS rights installs no packages. A model it can't reach fails the job; no right to invoke only warns.

import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { readCorpus } from "../app/src/corpus.mjs";

// What this checkout should be serving
export function expected() {
  const lock = readFileSync(new URL("../package-lock.json", import.meta.url));
  return {
    commit: process.env.GITHUB_SHA ?? execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
    corpus: readCorpus().digest,
    lock: `sha256:${createHash("sha256").update(lock).digest("hex")}`,
  };
}

// The fields that differ, as readable lines; empty means the release matches
export function compare(want, health) {
  if (health?.ok !== true) return ["health check is not ok"];
  return Object.keys(want)
    .filter((key) => health[key] !== want[key])
    .map((key) => `${key}: serving ${health[key] ?? "nothing"}, expected ${want[key]}`);
}

// Poll the health check until it matches or the attempts run out
export async function verify(url, want, { fetch = globalThis.fetch, attempts = 7, wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let problems = [];
  for (let i = 0; i < attempts; i++) {
    if (i) await wait(10000);
    try {
      const res = await fetch(url, { headers: { "cache-control": "no-cache" }, signal: AbortSignal.timeout(10000) });
      problems = compare(want, res.ok ? await res.json() : null);
      if (!res.ok) problems = [`health check answered HTTP ${res.status}`];
    } catch (err) {
      problems = [`health check unreachable (${err.name})`];
    }
    if (!problems.length) return [];
  }
  return problems;
}

// The canary's answer, from a direct invoke. It sends no "report", so the watcher hears only from the schedule
export function invokeCanary(name, run = execFileSync) {
  const dir = mkdtempSync(join(tmpdir(), "canary-"));
  try {
    const out = join(dir, "answer.json");
    const meta = JSON.parse(run("aws", ["lambda", "invoke", "--region", "us-east-1", "--function-name", name, "--cli-binary-format", "raw-in-base64-out", "--payload", JSON.stringify({ canary: true }), out], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 60000 }));
    return meta.FunctionError ? { canary: "failed", name: `the function ${meta.FunctionError.toLowerCase()} error` } : JSON.parse(readFileSync(out, "utf8"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// Whether the deployed function reaches its model, tried twice: { problem } stops the release, { warning } doesn't
export async function canary(name, { invoke = invokeCanary, wait = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let why;
  for (let i = 0; i < 2; i++) {
    if (i) await wait(10000);
    try {
      const answer = await invoke(name);
      if (answer?.canary === "ok") return {};
      why = answer?.name ?? "no canary answer";
    } catch (err) {
      // The CLI's refusal to let this role invoke, not the function's own answer about its model
      if (/AccessDenied/.test(err.stderr ?? "")) return { warning: `the model call was not checked: this role may not invoke ${name} (lambda:InvokeFunction)` };
      why = `the function couldn't be invoked (${String(err.stderr ?? "").match(/\((\w+)\)/)?.[1] ?? err.code ?? err.name})`;
    }
  }
  return { problem: `the model call failed: ${why}` };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const args = process.argv.slice(2);
  let healthUrl;
  try {
    healthUrl = new URL(args[0]);
  } catch {
    healthUrl = null;
  }
  if (args.length < 1 || args.length > 2 || !["http:", "https:"].includes(healthUrl?.protocol) || !healthUrl.hostname) {
    console.error("Usage: node scripts/verify-release.mjs https://host/path [function name]");
    process.exit(2);
  }
  const want = expected();
  const problems = await verify(healthUrl.href, want);
  if (problems.length) {
    console.error(`release check failed:\n  ${problems.join("\n  ")}`);
    process.exit(1);
  }
  console.log(`serving ${want.commit} with corpus ${want.corpus}`);
  if (args[1]) {
    const { problem, warning } = await canary(args[1]);
    if (problem) {
      console.error(`release check failed:\n  ${problem}`);
      process.exit(1);
    }
    if (warning) console.log(process.env.GITHUB_ACTIONS ? `::warning::${warning}` : warning);
    else console.log("the model answers");
  }
}
