// scripts/check-corpus.mjs - Compare a corpus export with Neo's stored corpus.
// Usage: node scripts/check-corpus.mjs [--corpus <directory or ref>] [--against content-clean]

import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { pageAddresses, postCard, wholeLinks } from "./build-corpus.mjs";

const REPOSITORY = "https://github.com/neon1llc/neon1-corpus.git";
const MANIFEST = new URL("../app/corpus/manifest.json", import.meta.url);

// Remove the page link that the Neo builder adds to fact document titles.
function normalize(text) {
  return text.replace(/^(# .+?) \(https?:\/\/[^)]+\)/, "$1").trim();
}

// Compare the bundle's document set and normalized text with manifest-listed corpus files.
export function compareCorpus(bundle, corpusDir) {
  if (!Array.isArray(bundle.files) || !bundle.files.length) throw new Error("corpus export has no documents");

  // The builder turns links between documents into page addresses, so the export gets the same before the two are compared
  const pages = pageAddresses(bundle);
  const exported = new Map();
  for (const doc of bundle.files) {
    if (!/^[a-z0-9-]+\.md$/.test(doc.file ?? "") || typeof doc.text !== "string") {
      throw new Error(`corpus export has an invalid document: ${doc.file ?? "(unnamed)"}`);
    }
    const name = doc.type === "directive" ? `directive-${doc.file}` : `corpus-${doc.file}`;
    if (exported.has(name)) throw new Error(`corpus export lists ${name} more than once`);
    exported.set(name, wholeLinks(doc.type === "post" ? postCard(doc) : doc.text.trim(), doc.source, pages));
  }

  const manifest = JSON.parse(readFileSync(join(corpusDir, "manifest.json"), "utf8"));
  const stored = new Map();
  for (const source of manifest.sources.filter(({ file }) => /^(corpus|directive)-/.test(file))) {
    if (!/^[a-z0-9-]+\.md$/.test(source.file) || stored.has(source.file)) {
      throw new Error(`corpus manifest has an invalid or repeated document: ${source.file}`);
    }
    const path = join(corpusDir, source.file);
    stored.set(source.file, existsSync(path) ? normalize(readFileSync(path, "utf8")) : null);
  }

  const added = [...exported.keys()].filter((name) => !stored.has(name) || stored.get(name) === null).sort();
  const missing = [...stored.keys()].filter((name) => !exported.has(name)).sort();
  const changed = [...exported.keys()]
    .filter((name) => stored.has(name) && stored.get(name) !== null && stored.get(name) !== exported.get(name))
    .sort();
  return { added, missing, changed, exported: exported.size, stored: stored.size };
}

// Accept branch names, tags, full refs, and commit IDs without passing options to git.
function validateRef(ref) {
  if (!ref || ref.startsWith("-") || /[\u0000-\u0020]/.test(ref)) throw new Error(`invalid corpus ref: ${ref}`);
  if (/^[0-9a-f]{40,64}$/i.test(ref)) return;
  try {
    execFileSync("git", ["check-ref-format", "--allow-onelevel", ref], { stdio: "ignore" });
  } catch {
    throw new Error(`invalid corpus ref: ${ref}`);
  }
}

// Check out a public corpus ref in a temporary directory so the source worktree stays untouched.
function checkoutRef(ref, directory) {
  validateRef(ref);
  const repo = join(directory, "neon1-corpus");
  execFileSync("git", ["init", "--quiet", repo], { stdio: "ignore" });
  execFileSync("git", ["-C", repo, "remote", "add", "origin", REPOSITORY], { stdio: "ignore" });
  execFileSync("git", ["-C", repo, "fetch", "--quiet", "--depth=1", "origin", ref], { stdio: "inherit" });
  execFileSync("git", ["-C", repo, "checkout", "--quiet", "FETCH_HEAD"], { stdio: "ignore" });
  const commit = execFileSync("git", ["-C", repo, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  return { repo, commit };
}

// Run neon1-corpus's own exporter, leaving all generated files in a temporary directory.
function exportCorpus(repo, output) {
  execFileSync("node", ["tools/export.mjs", "--target", "chat", "--out", output], {
    cwd: repo,
    stdio: "inherit",
  });
  return JSON.parse(readFileSync(join(output, "chat", "bundle.json"), "utf8"));
}

// Print every difference and return whether it should fail this check.
function report(result, { warning, ref }) {
  const differences = result.added.length + result.missing.length + result.changed.length;
  const label = warning ? "content-clean comparison" : "manifest-ref check";
  if (!differences) {
    console.log(`${label}: matches app/corpus (${result.exported} exported, ${result.stored} stored, ${ref})`);
    return false;
  }

  const lines = [
    `${label}: ${differences} difference(s), ${result.exported} exported and ${result.stored} stored (${ref})`,
    `added: ${result.added.join(", ") || "none"}`,
    `missing: ${result.missing.join(", ") || "none"}`,
    `changed: ${result.changed.join(", ") || "none"}`,
  ];
  if (warning) console.warn(`::warning::${lines.join("; ")}`);
  else console.error(lines.join("\n"));
  return !warning;
}

// Parse the small CLI surface and compare either the manifest ref or today's content-clean branch.
function main(args) {
  let corpusInput = null;
  let against = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--help") {
      console.log("Usage: node scripts/check-corpus.mjs [--corpus <directory or ref>] [--against content-clean]");
      return;
    }
    if (args[i] === "--corpus" && args[i + 1]) corpusInput = args[++i];
    else if (args[i] === "--against" && args[i + 1] === "content-clean") against = args[++i];
    else throw new Error(`unknown or incomplete option: ${args[i]}`);
  }
  if (against && corpusInput) throw new Error("--against content-clean cannot be combined with --corpus");

  const manifest = JSON.parse(readFileSync(MANIFEST, "utf8"));
  const source = manifest.sources.find(({ file }) => file.startsWith("corpus-"));
  const manifestRef = source?.revision?.replace(/^(?:neon1-corpus\s+)+/, "").trim();
  if (!manifestRef) throw new Error("corpus manifest has no neon1-corpus revision");
  const ref = against ?? manifestRef;
  const temporary = mkdtempSync(join(tmpdir(), "neon1-chat-corpus-check-"));
  try {
    let repo;
    let label;
    if (corpusInput && statSync(resolve(corpusInput), { throwIfNoEntry: false })?.isDirectory()) {
      repo = resolve(corpusInput);
      label = repo;
    } else {
      const selectedRef = corpusInput ?? ref;
      const source = checkoutRef(selectedRef, temporary);
      repo = source.repo;
      label = `${selectedRef} (${source.commit.slice(0, 7)})`;
    }
    const bundle = exportCorpus(repo, join(temporary, "export"));
    const result = compareCorpus(bundle, fileURLToPath(new URL("../app/corpus/", import.meta.url)));
    if (report(result, { warning: Boolean(against), ref: label })) process.exitCode = 1;
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(`corpus check failed: ${error.message}`);
    process.exitCode = 1;
  }
}
