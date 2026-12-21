/**
 * `web-shot.mjs --build`: the web export, one at a time per checkout, within a time limit, with its progress on the console.
 *
 * - **Lock:** `<site>.lock/` (made with `mkdir`, which only one process wins) holds the owner's pid. A second --build in the same
 *   checkout waits for it, saying so every 15 s, then exports itself; a lock whose owner is gone is taken over.
 * - **Swap:** Expo writes into `<site>.next/`, which replaces `<site>` only once the export succeeded, so a run shooting the
 *   last export meanwhile keeps a whole one, and a failed or stopped export leaves the last good one in place.
 * - **Limit:** the export (not the wait) gets `limit` seconds; then it is stopped, with every process it started.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

/** Seconds an export may take before it counts as hung: 3 to 6 times what it takes on this PC (74–127 s on 30.11.). */
export const EXPORT_LIMIT = 480;
const HEARTBEAT = 15_000;

/** The limit from `--export-limit` or `SA_WEB_EXPORT_LIMIT` (seconds, > 0); `undefined` for the default, null when malformed. */
export function parseLimit(value) {
  if (value === undefined || value === null || value === "") return undefined;
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM: it exists but belongs to someone else.
    return error.code === "EPERM";
  }
};

/** The lock's owner as written into it, or null when it is unreadable (just made, not yet written). */
const ownerOf = (lock) => {
  try {
    return JSON.parse(readFileSync(join(lock, "owner.json"), "utf8"));
  } catch {
    return null;
  }
};

/**
 * Takes the checkout's export lock, waiting (with a line every 15 s) while another live process holds it, at most `waitLimit`
 * ms. Resolves to a release function, or throws when the wait ran out.
 */
export async function takeLock(
  lock,
  { waitLimit, log, now = Date.now, sleep = (ms) => new Promise((done) => setTimeout(done, ms)) },
) {
  // The export folder of a fresh checkout doesn't exist yet.
  mkdirSync(dirname(lock), { recursive: true });
  const started = now();
  let said = 0;
  for (;;) {
    try {
      mkdirSync(lock);
      writeFileSync(
        join(lock, "owner.json"),
        JSON.stringify({ pid: process.pid, since: new Date(now()).toISOString() }),
      );
      let released = false;
      const release = () => {
        if (released) return;
        released = true;
        process.off("exit", release);
        rmSync(lock, { recursive: true, force: true });
      };
      process.once("exit", release);
      return release;
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
    const owner = ownerOf(lock);
    // An owner that died without releasing, or a lock left unwritten for a minute: nobody exports.
    const stale = owner ? !alive(owner.pid) : now() - started > 60_000;
    if (stale) {
      log(`  taking over the export lock of ${owner ? `pid ${owner.pid}, which is gone` : "nobody"} (${lock})`);
      rmSync(lock, { recursive: true, force: true });
      continue;
    }
    const waited = now() - started;
    if (waited > waitLimit) {
      throw new Error(
        `gave up after ${Math.round(waited / 1000)} s waiting for the export of pid ${owner?.pid} in this checkout (${lock})`,
      );
    }
    if (waited >= said) {
      log(
        `  waiting for another --build in this checkout (pid ${owner?.pid ?? "?"}, since ${owner?.since ?? "?"}), ${Math.round(waited / 1000)} s so far …`,
      );
      said += HEARTBEAT;
    }
    await sleep(1000);
  }
}

/** Stops a process and every process it started (Metro's workers): `taskkill /T` on Windows, its process group elsewhere. */
const stopTree = (child) => {
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  else {
    try {
      process.kill(-child.pid, "SIGKILL");
    } catch {
      child.kill("SIGKILL");
    }
  }
};

/** A line of Expo's output worth showing: not its list of every file written, nor blank. */
export const shown = (line) => line.trim() !== "" && !/\((?:[^()]*\| )?[\d.]+\s*[kKMG]?B\)\s*$/.test(line);

/**
 * Runs `command` (argv) with its output passed on line by line (prefixed `  expo: `), a line every 15 s of silence, stopped after
 * `limit` seconds. Resolves to `{ status, timedOut, tail }` (tail: its last lines).
 */
export function runLimited(command, { cwd, env, limit, log, logError }) {
  return new Promise((resolveRun) => {
    const started = Date.now();
    const child = spawn(command[0], command.slice(1), {
      cwd,
      env,
      stdio: ["ignore", "pipe", "pipe"],
      detached: process.platform !== "win32",
    });
    const tail = [];
    let last = Date.now();
    let timedOut = false;
    const take = (print) => {
      let rest = "";
      return (chunk) => {
        const lines = (rest + chunk.toString("utf8")).split(/\r?\n|\r/);
        rest = lines.pop();
        for (const line of lines) {
          tail.push(line);
          if (tail.length > 20) tail.shift();
          if (!shown(line)) continue;
          print(`  expo: ${line}`);
          last = Date.now();
        }
      };
    };
    child.stdout.on("data", take(log));
    child.stderr.on("data", take(logError));
    const heartbeat = setInterval(() => {
      if (Date.now() - last < HEARTBEAT) return;
      log(`  still exporting, ${Math.round((Date.now() - started) / 1000)} s of ${limit} s …`);
      last = Date.now();
    }, 1000);
    let finished = false;
    const finish = (status) => {
      if (finished) return;
      finished = true;
      clearInterval(heartbeat);
      clearTimeout(timer);
      resolveRun({ status, timedOut, tail });
    };
    const timer = setTimeout(() => {
      timedOut = true;
      stopTree(child);
      // A process that outlived the stop and still holds the pipe never lets `close` come.
      setTimeout(() => finish(null), 5000).unref();
    }, limit * 1000);
    child.on("close", finish);
  });
}

/** Replaces `site` by `next`, retrying while Windows holds a file in it open (a run serving the last export). */
async function swap(site, next) {
  const old = `${site}.old-${process.pid}`;
  for (let attempt = 0; ; attempt++) {
    try {
      if (existsSync(site)) renameSync(site, old);
      renameSync(next, site);
      break;
    } catch (error) {
      if (attempt >= 50 || !["EPERM", "EBUSY", "EACCES"].includes(error.code)) throw error;
      await new Promise((done) => setTimeout(done, 100));
    }
  }
  // A file a shooting run still has open keeps the old copy for now; the next swap's pid differs, so it never gets in the way.
  rmSync(old, { recursive: true, force: true, maxRetries: 5 });
}

/**
 * The export: lock, Expo into `<site>.next`, swap. Resolves to null when it worked, else the reason (one line) to print before
 * exit 1. `limit` in seconds.
 */
export async function exportWeb({ root, site, limit, log = console.log, logError = console.error }) {
  let release;
  try {
    release = await takeLock(`${site}.lock`, { waitLimit: limit * 1000 + 60_000, log });
  } catch (error) {
    return error.message;
  }
  try {
    const next = `${site}.next`;
    rmSync(next, { recursive: true, force: true });
    const expo = createRequire(join(root, "apps/mobile/package.json")).resolve("expo/bin/cli");
    const run = await runLimited([process.execPath, expo, "export", "--platform", "web", "--output-dir", next], {
      cwd: join(root, "apps/mobile"),
      // CI=1: plain lines instead of a progress bar redrawn in place, and never a question.
      env: { ...process.env, CI: "1", EXPO_PUBLIC_SA_DEBUG: "1", EXPO_NO_TELEMETRY: "1" },
      limit,
      log,
      logError,
    });
    if (run.timedOut) {
      rmSync(next, { recursive: true, force: true });
      return `web export stopped: it ran past its limit of ${limit} s (--export-limit S or SA_WEB_EXPORT_LIMIT=S to change it)`;
    }
    if (run.status !== 0) return `web export failed (exit ${run.status}); its last lines:\n${run.tail.join("\n")}`;
    await swap(site, next);
    return null;
  } finally {
    release();
  }
}
