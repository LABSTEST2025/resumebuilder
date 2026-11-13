#!/usr/bin/env node
// Static secret check (NFR2): fails when a tracked environment file, a
// browser-exposed variable, a secret read from `src/`, or a key-shaped value is
// committed. No dependency, no network.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";

const root = process.cwd();
const failures = new Set();

const trackedFiles = execFileSync("git", ["ls-files", "-z"], {
  cwd: root,
  encoding: "utf8",
})
  .split("\0")
  .filter(Boolean);

const KEY_PATTERNS = [
  { label: "an OpenRouter API key", pattern: /sk-or-v1-[A-Za-z0-9]{20,}/ },
  { label: "a Firecrawl API key", pattern: /fc-[A-Za-z0-9]{20,}/ },
];

function looksLikeEnvFile(file) {
  const name = basename(file);
  return name === ".env" || (name.startsWith(".env.") && name !== ".env.example");
}

function readUtf8(file) {
  try {
    return readFileSync(join(root, file), "utf8");
  } catch {
    return null;
  }
}

function listSourceFiles(dir) {
  const files = [];
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...listSourceFiles(path));
    } else if (entry.isFile()) {
      files.push(path);
    }
  }
  return files;
}

function checkSourceContent(file, content) {
  if (content.includes("NEXT_PUBLIC_")) {
    failures.add(
      `${file}: NEXT_PUBLIC_ is forbidden in src/ (it would expose a value to the browser)`,
    );
  }
  if (/process\.env\.(OPENROUTER|FIRECRAWL)/.test(content)) {
    failures.add(
      `${file}: a secret is read from process.env in src/ (only the Python agent may read it)`,
    );
  }
}

for (const file of trackedFiles) {
  if (looksLikeEnvFile(file)) {
    failures.add(`${file}: environment files must never be tracked (keep only .env.example)`);
  }

  const content = readUtf8(file);
  if (content === null) {
    continue;
  }

  if (file.startsWith("src/")) {
    checkSourceContent(file, content);
  }

  for (const { label, pattern } of KEY_PATTERNS) {
    if (pattern.test(content)) {
      failures.add(`${file}: contains a value that looks like ${label}`);
    }
  }
}

for (const file of listSourceFiles("src")) {
  const content = readUtf8(file);
  if (content !== null) {
    checkSourceContent(file, content);
  }
}

if (failures.size > 0) {
  console.error("check-no-secrets: forbidden secrets found:");
  for (const failure of failures) {
    console.error(`  - ${failure}`);
  }
  process.exit(1);
}

console.log(`check-no-secrets: ${trackedFiles.length} tracked files checked, no findings.`);
