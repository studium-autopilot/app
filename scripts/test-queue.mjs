#!/usr/bin/env node
// `npm test`: Vitest, one run at a time on a Windows machine.
//
//   npm test [-- <vitest arguments>]        (from a checkout's root; `npx vitest run <file>` stays outside the queue)
//
// Agents in several worktrees start `npm test` at the same moment. Two full runs at once took a 16 GB Windows PC into paging
// (1.12.2026: under 500 MB free, 25,000 pages read in a second, 95 node and workerd processes) and tests that pass alone passed
// their timeouts; each run alone takes about as long as one of the pair. So a run waits until no other `npm test` runs here,
// saying whose, then runs. The lock is a file in the temp folder, `{ pid, cwd, startedAt }`, which its run touches every 10 s; a
// lock whose process is gone, or that nobody touched for 2 minutes (a run killed with its whole tree), is taken over. A run
// that waited 45 minutes runs anyway, saying so. A lock it can't write (a full disk) is not left behind, and the run goes on
// without the queue, saying why.
// The queue is on only on Windows, outside CI (`CI` set: one run per runner), and unless `STUDIUM_TEST_QUEUE=off`: a build
// server with its own slots and memory caps would only have its runs wait for each other.
import { spawn } from "node:child_process";
import * as nodeFs from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

export const LOCK_PATH = join(tmpdir(), "studium-autopilot-npm-test.lock");
export const TOUCH_MS = 10_000;
export const STALE_MS = 120_000;
export const GIVE_UP_MS = 45 * 60_000;

const UNKNOWN = { pid: "?", cwd: "?", startedAt: "?" };

/** Whether `npm test` waits for the machine's other runs: on Windows, outside CI, unless switched off. */
export function queueOn(env = process.env, platform = process.platform) {
  return platform === "win32" && !env.CI && env.STUDIUM_TEST_QUEUE !== "off";
}

/** Whether process `pid` runs: signal 0 checks without sending anything. */
export function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}

/** The run a lock names, or null when its text doesn't name one. `file` is `{ text, mtimeMs }`. */
const holderOf = (file) => {
  try {
    const holder = JSON.parse(file.text);
    return Number.isInteger(holder?.pid) ? holder : null;
  } catch {
    return null;
  }
};

/**
 * What a lock found in the file means: `free` (none), `stale` (its process gone, or not touched for `STALE_MS`) or `held`, with
 * its holder. One that doesn't name a run is held until `STALE_MS` as well: a lock appears with its text in one step
 * (`writeLock`), except in a temp folder without hard links, where a run that stalls between creating and writing it keeps it.
 * `file` is `{ text, mtimeMs }` or null.
 */
export function lockState(file, now, isAlive) {
  if (file === null) return { kind: "free" };
  if (now - file.mtimeMs > STALE_MS) return { kind: "stale" };
  const holder = holderOf(file);
  if (holder === null) return { kind: "held", holder: UNKNOWN };
  return isAlive(holder.pid) ? { kind: "held", holder } : { kind: "stale" };
}

/**
 * What Windows answers for a lock file that is there but can't be opened now: a lock another process deleted while a third had
 * it open stays "delete pending" until that one closes it, and opening it meanwhile fails with EPERM, not ENOENT (1.12.2026: 1 of
 * 8 runs taking the lock 40 times each died of it). Such a lock is someone's: held, try again.
 */
const BUSY = new Set(["EPERM", "EACCES", "EBUSY"]);
const isBusy = (error) => BUSY.has(error?.code);

/** The lock file as `{ text, mtimeMs }`, null when there is none, or `"busy"` when it can't be read now. */
const readLock = (fs, path) => {
  try {
    return { text: fs.readFileSync(path, "utf8"), mtimeMs: fs.statSync(path).mtimeMs };
  } catch (error) {
    if (error.code === "ENOENT") return null;
    if (isBusy(error)) return "busy";
    throw error;
  }
};

/** Removes the lock and says whether it did: not while Windows still holds it open, nor another user's in a shared folder. */
const removeLock = (fs, path) => {
  try {
    fs.rmSync(path, { force: true });
    return true;
  } catch (error) {
    if (isBusy(error)) return false;
    throw error;
  }
};

/** Writes `text` to a new file at `path`: `"held"`, `"exists"`, `"busy"` or the error code that stopped it, which removes the file. */
const createWith = (fs, path, text) => {
  let fd;
  try {
    fd = fs.openSync(path, "wx");
  } catch (error) {
    if (error.code === "EEXIST") return "exists";
    if (isBusy(error)) return "busy";
    return error.code ?? String(error);
  }
  let written = false;
  try {
    fs.writeSync(fd, text);
    written = true;
    return "held";
  } catch (error) {
    return error.code ?? String(error);
  } finally {
    try {
      fs.closeSync(fd);
      if (!written) fs.rmSync(path, { force: true });
    } catch {
      // Can't be closed or removed either: as a lock, held until STALE_MS; as this process's own file, a stray one.
    }
  }
};

/** What Windows answers for a hard link on FAT32 and exFAT (EISDIR, measured 1.12.2026), and other file systems without links. */
const NO_LINKS = new Set(["EISDIR", "ENOTSUP", "ENOSYS", "EXDEV"]);

/**
 * Creates the lock with this process in it: `"held"`, `"exists"` (another waiter was quicker), `"busy"` (a deleted lock Windows
 * still holds open) or the error code that stopped it. The text goes into a file of this process's first, which then becomes the
 * lock through a hard link: the lock never exists without its text, and a run that stalls while writing holds nothing yet. A
 * temp folder without hard links (FAT, some network shares) gets the lock created and then written instead.
 */
const writeLock = (fs, path, text) => {
  const own = `${path}.${process.pid}-${Math.random().toString(36).slice(2)}.tmp`;
  const wrote = createWith(fs, own, text);
  if (wrote !== "held") return wrote === "exists" || wrote === "busy" ? "busy" : wrote;
  try {
    fs.linkSync(own, path);
    return "held";
  } catch (error) {
    if (error.code === "EEXIST") return "exists";
    // A refusal with no lock there is the file system's, not a deleted lock's.
    if (NO_LINKS.has(error.code) || (isBusy(error) && readLock(fs, path) === null)) return createWith(fs, path, text);
    return isBusy(error) ? "busy" : (error.code ?? String(error));
  } finally {
    try {
      fs.rmSync(own, { force: true });
    } catch {
      // Not the lock: a stray file in the temp folder.
    }
  }
};

const sameFile = (a, b) => a !== null && b !== null && a !== "busy" && b !== "busy" && a.text === b.text && a.mtimeMs === b.mtimeMs;

/**
 * Takes the lock at `path` for this process, waiting while another holds it. `say` gets a line when the wait begins and each
 * minute after. Resolves `{ kind: "held" }` once held, `{ kind: "timeout" }` after `giveUpMs` of waiting, or
 * `{ kind: "unwritable", code }` when the lock can't be created (a full disk), which leaves no lock behind. Every pass that
 * doesn't end it checks `giveUpMs` and sleeps `pollMs`, so a lock that never goes away costs a read per poll, not a core.
 * `fs` is for tests.
 */
export async function acquire(
  path,
  { cwd = process.cwd(), now = Date.now, isAlive = alive, sleep, say, pollMs = 2_000, giveUpMs = GIVE_UP_MS, fs = nodeFs },
) {
  const started = now();
  let saidAt = null;
  for (;;) {
    const file = readLock(fs, path);
    let state = file === "busy" ? { kind: "held", holder: UNKNOWN } : lockState(file, now(), isAlive);
    // Only the stale lock that was read: another waiter may have taken it over since. Two waiters can still both get through
    // in a rare moment, which is no worse than without the queue. One that changed meanwhile, or that can't be removed (Windows
    // holds it open, or another user's in a shared folder), is waited on like a held one.
    if (state.kind === "stale" && !(sameFile(readLock(fs, path), file) && removeLock(fs, path))) {
      state = { kind: "held", holder: holderOf(file) ?? UNKNOWN };
    }
    if (state.kind !== "held") {
      const written = writeLock(fs, path, JSON.stringify({ pid: process.pid, cwd, startedAt: new Date(now()).toISOString() }));
      if (written === "held") return { kind: "held" };
      if (written !== "exists" && written !== "busy") return { kind: "unwritable", code: written };
      // Another waiter was quicker, or a deleted lock Windows still holds open: wait as for a held one.
      const other = written === "exists" ? readLock(fs, path) : null;
      state = { kind: "held", holder: (other !== null && other !== "busy" && holderOf(other)) || UNKNOWN };
    }
    if (now() - started >= giveUpMs) return { kind: "timeout" };
    if (saidAt === null || now() - saidAt >= 60_000) {
      const { pid, cwd: where, startedAt } = state.holder;
      const waited = Math.round((now() - started) / 60_000);
      say(`npm test: waiting for the run in ${where} (pid ${pid}, since ${startedAt})${waited ? `, ${waited} min so far` : ""}`);
      saidAt = now();
    }
    await sleep(pollMs);
  }
}

/** Gives the lock back if it is still this process's. */
export function release(path, fs = nodeFs) {
  const file = readLock(fs, path);
  let pid = null;
  try {
    pid = file && file !== "busy" && JSON.parse(file.text).pid;
  } catch {
    // Not this process's: it writes the whole lock at once.
  }
  if (pid === process.pid) removeLock(fs, path);
}

function runVitest(args) {
  const vitest = join(dirname(createRequire(import.meta.url).resolve("vitest/package.json")), "vitest.mjs");
  const child = spawn(process.execPath, [vitest, "run", ...args], { stdio: "inherit" });
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
  return new Promise((resolve) => child.on("exit", (code, signal) => resolve(code ?? (signal ? 1 : 0))));
}

async function main(args) {
  if (!queueOn()) process.exit(await runVitest(args));
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const lock = await acquire(LOCK_PATH, { sleep, say: (line) => console.error(line) });
  if (lock.kind === "timeout") console.error(`npm test: waited ${GIVE_UP_MS / 60_000} min for the other run; running anyway`);
  if (lock.kind === "unwritable") console.error(`npm test: can't write the lock ${LOCK_PATH} (${lock.code}); running without the queue`);
  if (lock.kind !== "held") process.exit(await runVitest(args));
  process.on("exit", () => release(LOCK_PATH));
  const touch = setInterval(() => {
    const at = new Date();
    try {
      nodeFs.utimesSync(LOCK_PATH, at, at);
    } catch {
      // Taken over or removed: this run goes on; the next waiter decides from what the file says.
    }
  }, TOUCH_MS);
  const code = await runVitest(args);
  clearInterval(touch);
  process.exit(code);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
