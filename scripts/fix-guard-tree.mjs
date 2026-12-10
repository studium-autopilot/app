// The working tree without a commit's fix, for check-fix-guard.mjs: the fix's hunks reverted in place, and every file put back
// byte for byte however the run ends.
//
// In place, not in a copy: the tests import the workspace packages through node_modules links into this checkout
// (`@studium-autopilot/core` -> packages/core), so a reverted copy elsewhere would still load this checkout's fixed source and
// pass. `strayLinks` refuses a checkout whose links lead somewhere else.
//
// Putting back: before the revert, each fix file's bytes and mode (or its absence) go to memory and to a backup in the git
// directory (`git rev-parse --git-path fix-guard-backup.json`, never in the working tree). The run's end, a thrown error and
// `process.exit` (which the signal handlers of check-fix-guard.mjs call) restore from memory; a hard kill (SIGKILL, a closed
// window on Windows, power) leaves the backup, and the next run restores from it before anything else. Either way only a file
// still as the revert left it goes back: one changed meanwhile (other threads work in the main checkout) stays, with the backup.
// The backup names the running check's pid: a second check in the same checkout refuses while it runs.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const git = (root, args, input) => execFileSync("git", args, { cwd: root, encoding: "utf8", input, stdio: ["pipe", "pipe", "pipe"], maxBuffer: 1 << 28 });

/** Where the backup of a running check lives: the checkout's own git directory, a worktree's own one included. */
export const backupPath = (root) => resolve(root, git(root, ["rev-parse", "--git-path", "fix-guard-backup.json"]).trim());

const hashOf = (full) => (existsSync(full) ? createHash("sha256").update(readFileSync(full)).digest("hex") : null);

/** Each path's bytes and mode, or null when it doesn't exist; and the directories above them that exist now. */
function snapshot(root, paths) {
  const files = paths.map((path) => {
    const full = join(root, path);
    if (!existsSync(full)) return { path, data: null, hash: null };
    const data = readFileSync(full);
    return { path, data: data.toString("base64"), mode: statSync(full).mode & 0o777, hash: createHash("sha256").update(data).digest("hex") };
  });
  const dirs = [...new Set(paths.flatMap(ancestors))].filter((dir) => existsSync(join(root, dir)));
  return { files, dirs };
}

function ancestors(path) {
  const found = [];
  for (let dir = dirname(path); dir !== "." && dir !== "/" && dir !== ""; dir = dirname(dir)) found.push(dir);
  return found;
}

/** Writes each file back as the snapshot has it (skipping one that already is), then removes directories the revert created. */
function putBack(root, { files, dirs }, only = () => true) {
  for (const file of files.filter(only)) {
    const full = join(root, file.path);
    if (file.data === null) {
      rmSync(full, { force: true });
    } else if (hashOf(full) !== file.hash) {
      mkdirSync(dirname(full), { recursive: true });
      writeFileSync(full, Buffer.from(file.data, "base64"));
      chmodSync(full, file.mode);
    }
  }
  const existed = new Set(dirs);
  const created = [...new Set(files.flatMap((file) => ancestors(file.path)))].filter((dir) => !existed.has(dir));
  for (const dir of created.sort((a, b) => b.length - a.length)) {
    const full = join(root, dir);
    if (existsSync(full) && readdirSync(full).length === 0) rmdirSync(full);
  }
}

/**
 * Which backed-up files go back: those the revert left as it made them. One that is neither as before the run nor as the revert
 * left it was changed meanwhile (another thread's edit in this checkout, or the caller's after a hard kill) and stays.
 */
function sortOut(root, backup) {
  const restored = [];
  const kept = [];
  for (const entry of backup.files) {
    const now = hashOf(join(root, entry.path));
    if (now === entry.hash) continue;
    if (backup.reverted === null || now === backup.reverted[entry.path]) restored.push(entry.path);
    else kept.push(entry.path);
  }
  putBack(root, backup, (entry) => restored.includes(entry.path));
  return { restored, kept };
}

/** Whether the process that wrote a backup still runs: a check in progress, whose files must not be touched. */
function alive(pid) {
  if (!Number.isInteger(pid)) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}

/** Whether the commit's fix reverts cleanly against the working tree; git's message when it doesn't. */
export function revertProblem(root, patch) {
  try {
    git(root, ["apply", "-R", "--check", "-"], patch);
    return null;
  } catch (error) {
    return String(error.stderr || error.message).trim();
  }
}

/**
 * Runs `run()` with the fix's hunks (`patch`, a `git diff --binary` of the commit limited to `paths`) reverted in the working
 * tree, and puts every path back exactly as it was afterwards, also when `run` throws or the process exits early. Resolves to
 * `{ value, kept, backup }`: `kept` are the files changed during the run, left as they are with their backup; or to
 * `{ running }`, the pid of another check whose backup is there, when nothing was touched.
 */
export async function withoutFix(root, { patch, paths, commit }, run) {
  const file = backupPath(root);
  const backup = { commit, pid: process.pid, startedAt: new Date().toISOString(), ...snapshot(root, paths), reverted: null };
  try {
    writeFileSync(file, JSON.stringify(backup), { flag: "wx" });
  } catch (error) {
    if (error.code === "EEXIST") return { running: JSON.parse(readFileSync(file, "utf8")).pid };
    throw error;
  }
  let kept = null;
  const restore = () => {
    if (kept !== null) return;
    kept = sortOut(root, backup).kept;
    if (kept.length === 0) rmSync(file, { force: true });
    else writeFileSync(file, JSON.stringify({ ...backup, pid: null }));
  };
  process.on("exit", restore);
  let value;
  try {
    git(root, ["apply", "-R", "-"], patch);
    backup.reverted = Object.fromEntries(paths.map((path) => [path, hashOf(join(root, path))]));
    writeFileSync(file, JSON.stringify(backup));
    value = await run();
  } finally {
    restore();
    process.off("exit", restore);
  }
  return { value, kept, backup: file };
}

/**
 * Puts back what a hard-killed run left reverted, from its backup. A file that is neither as before the run nor as the revert
 * left it was changed since: it stays, and so does the backup. Returns null when no run left a backup, and `{ running }` when
 * the run that wrote it is still going: its files are reverted on purpose.
 */
export function recoverInterrupted(root) {
  const file = backupPath(root);
  if (!existsSync(file)) return null;
  const backup = JSON.parse(readFileSync(file, "utf8"));
  if (alive(backup.pid)) return { running: backup.pid, commit: backup.commit, startedAt: backup.startedAt };
  const { restored, kept } = sortOut(root, backup);
  if (kept.length === 0) rmSync(file, { force: true });
  return { commit: backup.commit, startedAt: backup.startedAt, restored, kept, backup: file };
}

/**
 * Workspace packages that Node and Vite, looking up node_modules from the root or a workspace, would load from somewhere other
 * than this checkout's copy (a nested worktree without its own `npm ci` finds the outer checkout's links). Tests there would
 * import the un-reverted source.
 */
export function strayLinks(root) {
  const manifest = join(root, "package.json");
  if (!existsSync(manifest)) return [];
  const dirs = (JSON.parse(readFileSync(manifest, "utf8")).workspaces ?? []).flatMap((pattern) => {
    if (!pattern.endsWith("/*")) return [pattern];
    const parent = pattern.slice(0, -2);
    if (!existsSync(join(root, parent))) return [];
    return readdirSync(join(root, parent), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => `${parent}/${entry.name}`);
  });
  const packages = dirs
    .filter((dir) => existsSync(join(root, dir, "package.json")))
    .map((dir) => ({ dir, name: JSON.parse(readFileSync(join(root, dir, "package.json"), "utf8")).name }))
    .filter(({ name }) => typeof name === "string");
  const problems = new Map();
  for (const from of ["", ...packages.map(({ dir }) => dir)]) {
    for (const { dir, name } of packages) {
      const found = lookup(join(root, from), name);
      const real = found && realpathSync.native(found);
      if (real && real !== realpathSync.native(join(root, dir)) && !problems.has(name)) {
        problems.set(name, `${name} (from ${from || "the root"}) loads ${real}, not this checkout's ${dir}`);
      }
    }
  }
  return [...problems.values()];
}

/** The package directory Node's lookup finds for `name` from `start`: node_modules/<name> in it or the nearest folder above. */
function lookup(start, name) {
  for (let dir = start; ; dir = dirname(dir)) {
    const candidate = join(dir, "node_modules", name);
    if (existsSync(candidate)) return candidate;
    if (dirname(dir) === dir) return null;
  }
}
