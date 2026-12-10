#!/usr/bin/env node
// Fails when node_modules no longer matches package-lock.json, before tests or the type check run against it.
//
//   node scripts/check-deps.mjs        (runs before `npm test` and `npm run typecheck`, from the repo root)
//
// A checkout that pulls a dependency change without `npm ci` keeps the old node_modules: tests then fail with "cannot find
// module" in files nobody touched, and CI, which installs fresh, stays green. npm records what it installed in
// node_modules/.package-lock.json; this compares that with the lockfile. Optional packages for other platforms are skipped.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const installedPath = join(root, "node_modules/.package-lock.json");
const read = (path) => JSON.parse(readFileSync(path, "utf8")).packages;

if (!existsSync(installedPath)) {
  console.error("node_modules is missing or was not installed by npm. Run `npm ci`.");
  process.exit(1);
}

const locked = read(join(root, "package-lock.json"));
const installed = read(installedPath);
const problems = [];
for (const [path, entry] of Object.entries(locked)) {
  if (path === "" || entry.optional) continue;
  const have = installed[path];
  if (!have) problems.push(`${path}: missing (lockfile has ${entry.version ?? "a link"})`);
  else if (have.version !== entry.version) problems.push(`${path}: ${have.version} installed, lockfile has ${entry.version}`);
}

if (problems.length > 0) {
  console.error(`node_modules does not match package-lock.json (${problems.length}):`);
  for (const line of problems.slice(0, 10)) console.error(`  ${line}`);
  if (problems.length > 10) console.error(`  … and ${problems.length - 10} more`);
  console.error("Run `npm ci`, then rerun the command.");
  process.exit(1);
}
