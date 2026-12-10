// Throwaway git repos for the fix guard's tests (check-fix-guard.test.mjs, fix-guard-tree.test.mjs): each a tiny project whose
// tests Vitest runs with globals, so they need no node_modules of their own.
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { backupPath } from "./fix-guard-tree.mjs";

export const SCRIPT = fileURLToPath(new URL("./check-fix-guard.mjs", import.meta.url));

export const git = (dir, ...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

export function write(dir, files) {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
}

/** Commits `files` (path to text) and returns the commit's hash. */
export function commit(dir, message, files) {
  write(dir, files);
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", message);
  return git(dir, "rev-parse", "HEAD").trim();
}

/** A new repo (its real path) with one commit of `files` beside the project's package.json, .gitignore and Vitest config. */
export function repo(files) {
  const dir = realpathSync.native(mkdtempSync(join(tmpdir(), "fix-guard-test-")));
  git(dir, "init", "-q");
  for (const [key, value] of [["user.name", "Test"], ["user.email", "test@example.org"], ["commit.gpgsign", "false"], ["core.autocrlf", "false"]]) {
    git(dir, "config", key, value);
  }
  commit(dir, "base", {
    "package.json": '{ "private": true, "type": "module" }\n',
    ".gitignore": "node_modules/\n",
    // One worker: the repos hold a few tiny test files, and more workers only load the machine the outer suite runs on.
    "vitest.config.mjs": "export default { test: { globals: true, maxWorkers: 1 } };\n",
    ...files,
  });
  return dir;
}

export const remove = (dir) => rmSync(dir, { recursive: true, force: true, maxRetries: 5 });

/** What must be the same before and after a check: git's status, every file's path and bytes, and no backup left. */
export function state(dir) {
  const hash = createHash("sha256");
  const walk = (rel) => {
    for (const entry of readdirSync(join(dir, rel), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (entry.name === ".git" || entry.name === "node_modules") continue;
      const path = rel ? `${rel}/${entry.name}` : entry.name;
      hash.update(`${entry.isDirectory() ? "dir" : "file"} ${path}\n`);
      if (entry.isDirectory()) walk(path);
      else hash.update(readFileSync(join(dir, path)));
    }
  };
  walk("");
  return { status: git(dir, "status", "--porcelain", "--untracked-files=all"), hash: hash.digest("hex"), backup: existsSync(backupPath(dir)) };
}

/** Runs the script in `dir`: its exit code, its last line and all it printed. */
export function check(dir, ...args) {
  const run = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: dir, encoding: "utf8" });
  return { code: run.status, last: run.stdout.trim().split("\n").at(-1), out: `${run.stdout}${run.stderr}` };
}
