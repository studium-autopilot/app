#!/usr/bin/env node
/**
 * Keeps the agent-facing docs honest (AGENTS.md, .claude/skills, docs/, the READMEs): every repo path they name in backticks
 * exists, every pnpm script they name exists in the package it names, commands use pnpm rather than npm, and no status lines
 * ("live since", "not yet live"), which go stale. Prints one line per problem and exits 1 when there is one.
 *
 *   node scripts/docs-check.mjs
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const TOP = ["apps", "packages", "scripts", "docs", "selfhost", "eslint-plugin-studium", ".github", ".claude"];
/** Generated or store text, not instructions: the privacy policy, store listings, fixture notes. */
const SKIP = [
  /^docs\/datenschutz\.md$/,
  /^apps\/desktop\/store\/(listing|iarc|certification)/,
  /\/fixtures\//,
  /\/evals\/runs\//,
];
/** Build output a doc may name before it exists. */
const GENERATED = /(^|\/)(dist|\.wrangler|android|ios|node_modules)(\/|$)/;
const STATUS = /\b(live since|not yet live|isn't live yet|until \d{1,2}\.\d{1,2}\.(\d{2,4})? it was|phase \d+ must)\b/i;
const PNPM_BUILTINS = new Set(["install", "add", "remove", "exec", "dlx", "approve", "store", "why", "list", "update"]);

/** The agent-facing markdown files, relative to `root` with forward slashes. */
export function docFiles(root = ROOT) {
  const out = ["AGENTS.md", "CLAUDE.md", "README.md", "CONTRIBUTING.md"].filter((name) => existsSync(join(root, name)));
  const walk = (dir) => {
    for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
      if (["node_modules", "worktrees", "dist"].includes(entry.name)) continue;
      const rel = `${dir}/${entry.name}`;
      if (entry.isDirectory()) walk(rel);
      else if (entry.name.endsWith(".md") && !SKIP.some((re) => re.test(rel))) out.push(rel);
    }
  };
  for (const dir of ["docs", ".claude", "scripts", "selfhost", "apps", "packages"]) {
    if (existsSync(join(root, dir))) walk(dir);
  }
  return out;
}

/** Backticked tokens that name a repo path: they start with a top-level folder and hold no placeholder or glob. */
export function repoPaths(line) {
  const paths = [];
  for (const [, token] of line.matchAll(/`([^`\s]+)`/g)) {
    const path = token.replace(/[),.:;/]+$/, "").replace(/:\d+$/, "");
    if (!TOP.some((top) => path === top || path.startsWith(`${top}/`))) continue;
    if (/[*<>{}$|]|\.\.\./.test(path) || GENERATED.test(path)) continue;
    paths.push(path);
  }
  return paths;
}

/**
 * Problems in one doc. `exists(path)` says whether a repo path exists; `scripts` maps "" (the root) and each workspace
 * package's name to its script names.
 */
export function docProblems(file, text, { exists, scripts }) {
  const problems = [];
  text.split("\n").forEach((line, i) => {
    const at = `${file}:${i + 1}`;
    for (const path of repoPaths(line)) if (!exists(path)) problems.push(`${at}: no such path \`${path}\``);
    if (/(^|[\s`(])npm (ci|run|test|install|exec)\b|\s-w (apps|packages|@studium)/.test(line)) {
      problems.push(`${at}: the repo uses pnpm (\`pnpm --filter <package> run <script>\`), not npm`);
    }
    for (const [, pkg, name] of line.matchAll(/\bpnpm --filter ([^\s`]+) run ([\w:-]+)/g)) {
      if (!scripts.get(pkg)?.has(name)) problems.push(`${at}: \`${pkg}\` has no script \`${name}\``);
    }
    for (const [, name] of line.matchAll(/\bpnpm (?:run )?([a-z][\w:-]*)/g)) {
      if (!PNPM_BUILTINS.has(name) && !scripts.get("")?.has(name)) problems.push(`${at}: no root script \`${name}\``);
    }
    // A quoted phrase is an example of one, not a status line.
    if (STATUS.test(line.replace(/"[^"]*"/g, "")))
      problems.push(`${at}: status line: live state is read from the live system`);
  });
  return problems;
}

/** Script names of the root ("") and of every workspace package by name. */
export function workspaceScripts(root = ROOT) {
  const read = (dir) => JSON.parse(readFileSync(join(root, dir, "package.json"), "utf8"));
  const scripts = new Map([["", new Set(["test", ...Object.keys(read(".").scripts ?? {})])]]);
  for (const group of ["apps", "packages"]) {
    for (const entry of readdirSync(join(root, group), { withFileTypes: true })) {
      if (!entry.isDirectory() || !existsSync(join(root, group, entry.name, "package.json"))) continue;
      const pkg = read(`${group}/${entry.name}`);
      scripts.set(pkg.name, new Set(Object.keys(pkg.scripts ?? {})));
    }
  }
  return scripts;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const context = { exists: (path) => existsSync(join(ROOT, path)), scripts: workspaceScripts() };
  const problems = docFiles().flatMap((file) => docProblems(file, readFileSync(join(ROOT, file), "utf8"), context));
  for (const problem of problems) console.log(problem);
  console.log(`${problems.length} problem(s)`);
  process.exit(problems.length ? 1 : 0);
}
