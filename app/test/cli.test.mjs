// app/test/cli.test.mjs - Check command line argument errors without making network calls.

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const verifyRelease = fileURLToPath(new URL("../../scripts/verify-release.mjs", import.meta.url));
const buildCorpus = fileURLToPath(new URL("../../scripts/build-corpus.mjs", import.meta.url));

test("release check rejects a missing health URL", () => {
  const result = spawnSync(process.execPath, [verifyRelease], { encoding: "utf8", timeout: 5000 });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /^Usage:/);
});

test("release check rejects a malformed health URL", () => {
  const result = spawnSync(process.execPath, [verifyRelease, "https://"], { encoding: "utf8", timeout: 5000 });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /^Usage:/);
});

test("corpus builder rejects a bundle flag without a file", () => {
  const result = spawnSync(process.execPath, [buildCorpus, "--bundle"], { encoding: "utf8", timeout: 5000 });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /^Usage:/);
});
