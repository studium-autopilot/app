#!/usr/bin/env node
// Fails when node_modules no longer matches pnpm-lock.yaml, before tests or the type check run against it.
//
//   node scripts/check-deps.mjs        (runs before `pnpm test` and `pnpm run typecheck`, from the repo root)
//
// A checkout that pulls a dependency change without `pnpm install --frozen-lockfile` keeps the old node_modules: tests then
// fail with "cannot find module" in files nobody touched, and CI, which installs fresh, stays green. pnpm records the lockfile
// it installed in node_modules/.pnpm/lock.yaml with the same top-level sections (in a different order, without leading `---`);
// this compares every top-level section against pnpm-lock.yaml.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/** Splits the workspace YAML document of a pnpm lockfile into its top-level sections. */
export function splitLockSections(text) {
  // pnpm v12 writes packageManagerDependencies in an earlier YAML document before `---`; node_modules/.pnpm/lock.yaml holds only the workspace document.
  const docs = text
    .replace(/\r\n/g, "\n")
    .split(/^---\s*$/m)
    .map((doc) => doc.trim())
    .filter(Boolean);
  const workspaceDoc = docs.at(-1) ?? "";
  const sections = new Map();
  let current = null;
  for (const line of workspaceDoc.split("\n")) {
    const match = line.match(/^([A-Za-z0-9_-]+):/);
    if (match) {
      current = match[1];
      sections.set(current, [line]);
    } else if (current !== null) {
      sections.get(current).push(line);
    }
  }
  return new Map([...sections].map(([key, lines]) => [key, lines.join("\n").trim()]));
}

/** Names of top-level sections that differ between `locked` and `installed` lockfile text. */
export function lockfileMismatch(lockedText, installedText) {
  const locked = splitLockSections(lockedText);
  const installed = splitLockSections(installedText);
  const keys = new Set([...locked.keys(), ...installed.keys()]);
  return [...keys].filter((key) => locked.get(key) !== installed.get(key)).sort();
}

function main() {
  const root = process.cwd();
  const lockPath = join(root, "pnpm-lock.yaml");
  const installedPath = join(root, "node_modules/.pnpm/lock.yaml");

  if (!existsSync(installedPath)) {
    console.error("node_modules is missing or was not installed by pnpm. Run `pnpm install --frozen-lockfile`.");
    process.exit(1);
  }

  const diffs = lockfileMismatch(readFileSync(lockPath, "utf8"), readFileSync(installedPath, "utf8"));
  if (diffs.length > 0) {
    console.error(`node_modules does not match pnpm-lock.yaml (changed sections: ${diffs.join(", ")}).`);
    console.error("Run `pnpm install --frozen-lockfile`, then rerun the command.");
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
