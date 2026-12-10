// app/test/check-corpus.test.mjs - Compare exported documents with Neo's manifest-listed bundle.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compareCorpus } from "../../scripts/check-corpus.mjs";

// Build a stored corpus fixture and compare it with an in-memory export fixture.
async function compare(storedDocs, exportedDocs) {
  const root = await mkdtemp(join(tmpdir(), "check-corpus-test-"));
  const corpusDir = join(root, "corpus");
  await mkdir(corpusDir);
  try {
    await writeFile(
      join(corpusDir, "manifest.json"),
      JSON.stringify({ sources: storedDocs.map(({ name }) => ({ file: name })) }),
    );
    await Promise.all(storedDocs.map(({ name, text }) => writeFile(join(corpusDir, name), text)));
    return compareCorpus({ files: exportedDocs }, corpusDir);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

const about = { file: "company-about.md", type: "page", text: "# About\n\nPublic words about neon1.\n" };
const directive = { file: "neo-chat.md", type: "directive", text: "# Neo directive\n\nKeep replies grounded.\n" };

// A matching fixture removes the page URL added by the corpus builder before comparing text.
test("matching export and stored corpus pass", async () => {
  const result = await compare(
    [
      { name: "corpus-company-about.md", text: "# About (https://neon1.tech/)\n\nPublic words about neon1.\n" },
      { name: "directive-neo-chat.md", text: directive.text },
    ],
    [about, directive],
  );
  assert.deepEqual(result, { added: [], missing: [], changed: [], exported: 2, stored: 2 });
});

// Changed body text is reported without hiding the other documents that still match.
test("a changed document fails comparison", async () => {
  const result = await compare(
    [{ name: "corpus-company-about.md", text: "# About (https://neon1.tech/)\n\nOld text.\n" }],
    [about],
  );
  assert.deepEqual(result.changed, ["corpus-company-about.md"]);
});

// Export-only documents identify corpus additions that Neo does not yet contain.
test("a missing stored document is reported as an addition", async () => {
  const result = await compare(
    [{ name: "corpus-company-about.md", text: "# About (https://neon1.tech/)\n\nPublic words about neon1.\n" }],
    [about, { file: "new-page.md", type: "page", text: "# New page\n\nNew public words.\n" }],
  );
  assert.deepEqual(result.added, ["corpus-new-page.md"]);
});

// Stored-only documents identify corpus entries that should leave Neo's bundle.
test("an extra stored document is reported as missing from the export", async () => {
  const result = await compare(
    [
      { name: "corpus-company-about.md", text: "# About (https://neon1.tech/)\n\nPublic words about neon1.\n" },
      { name: "corpus-retired.md", text: "# Retired\n\nOld public words.\n" },
    ],
    [about],
  );
  assert.deepEqual(result.missing, ["corpus-retired.md"]);
});
