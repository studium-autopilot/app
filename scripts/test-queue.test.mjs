import * as nodeFs from "node:fs";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { acquire, GIVE_UP_MS, lockState, queueOn, release, STALE_MS } from "./test-queue.mjs";

describe("queueOn", () => {
  it("is on on Windows outside CI, and off with CI set, with STUDIUM_TEST_QUEUE=off, and on any other system", () => {
    expect(queueOn({}, "win32")).toBe(true);
    expect(queueOn({ STUDIUM_TEST_QUEUE: "on" }, "win32")).toBe(true);
    expect(queueOn({ CI: "true" }, "win32")).toBe(false);
    expect(queueOn({ STUDIUM_TEST_QUEUE: "off" }, "win32")).toBe(false);
    // A build server's own slots (oracle-ci runs with a clean environment, so without CI) would only wait for each other.
    expect(queueOn({}, "linux")).toBe(false);
    expect(queueOn({}, "darwin")).toBe(false);
  });
});

const NOW = Date.UTC(2026, 11, 1, 9, 0);
const OTHER = { pid: 4242, cwd: "C:/other/worktree", startedAt: "2026-12-01T08:55:00.000Z" };

describe("lockState", () => {
  const file = (holder, ageMs = 0) => ({ text: JSON.stringify(holder), mtimeMs: NOW - ageMs });

  it("is free without a lock, held by a running process touched lately, stale when that process is gone", () => {
    expect(lockState(null, NOW, () => true)).toEqual({ kind: "free" });
    expect(lockState(file(OTHER, 5_000), NOW, () => true)).toEqual({ kind: "held", holder: OTHER });
    expect(lockState(file(OTHER, 5_000), NOW, () => false)).toEqual({ kind: "stale" });
  });

  it("is stale once nobody touched it for two minutes, though its pid runs (a reused pid)", () => {
    expect(lockState(file(OTHER, STALE_MS + 1), NOW, () => true)).toEqual({ kind: "stale" });
  });

  it("holds one that names no run (being written without hard links) as long as a touched one, not a moment less", () => {
    expect(lockState({ text: "", mtimeMs: NOW - 11_000 }, NOW, () => false)).toEqual({ kind: "held", holder: { pid: "?", cwd: "?", startedAt: "?" } });
    expect(lockState({ text: "{", mtimeMs: NOW - STALE_MS }, NOW, () => false).kind).toBe("held");
    expect(lockState({ text: "", mtimeMs: NOW - STALE_MS - 1 }, NOW, () => false).kind).toBe("stale");
  });
});

describe("acquire and release", () => {
  let dir = "";
  let path = "";
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "test-queue-"));
    path = join(dir, "lock");
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  /** A clock that moves only when the waiter sleeps, and the lines it says. */
  const waiter = (isAlive) => {
    let now = NOW;
    const said = [];
    return { said, options: { cwd: "C:/this", now: () => now, isAlive, sleep: async (ms) => void (now += ms), say: (line) => said.push(line) } };
  };
  const writeOther = (ageMs = 0) => {
    writeFileSync(path, JSON.stringify(OTHER));
    const at = new Date(NOW - ageMs);
    utimesSync(path, at, at);
  };

  it("takes a free lock at once, writes this process into it, and release removes only its own", async () => {
    const { said, options } = waiter(() => true);
    expect(await acquire(path, options)).toEqual({ kind: "held" });
    expect(JSON.parse(readFileSync(path, "utf8"))).toMatchObject({ pid: process.pid, cwd: "C:/this" });
    expect(said).toEqual([]);
    release(path);
    expect(existsSync(path)).toBe(false);
    writeOther();
    release(path);
    expect(existsSync(path)).toBe(true);
  });

  it("takes over a lock whose process is gone, saying nothing", async () => {
    writeOther();
    const { said, options } = waiter(() => false);
    expect(await acquire(path, options)).toEqual({ kind: "held" });
    expect(JSON.parse(readFileSync(path, "utf8")).pid).toBe(process.pid);
    expect(said).toEqual([]);
  });

  it("waits while another run holds it, naming that run, and takes it once that run gives it back", async () => {
    writeOther();
    let polls = 0;
    const { said, options } = waiter(() => true);
    const sleep = async (ms) => {
      await options.sleep(ms);
      if (++polls === 3) rmSync(path);
    };
    expect(await acquire(path, { ...options, sleep })).toEqual({ kind: "held" });
    expect(polls).toBe(3);
    expect(said).toEqual([`npm test: waiting for the run in ${OTHER.cwd} (pid ${OTHER.pid}, since ${OTHER.startedAt})`]);
  });

  it("gives up after 45 minutes of a held lock, saying each minute how long it waited", async () => {
    const { said, options } = waiter(() => true);
    // The other run keeps touching its lock, as its heartbeat does.
    const sleep = async (ms) => {
      await options.sleep(ms);
      writeOther();
      utimesSync(path, new Date(options.now()), new Date(options.now()));
    };
    writeOther();
    expect(await acquire(path, { ...options, sleep, pollMs: 60_000 })).toEqual({ kind: "timeout" });
    expect(options.now() - NOW).toBeGreaterThanOrEqual(GIVE_UP_MS);
    expect(said).toHaveLength(45);
    expect(said.at(-1)).toMatch(/, 44 min so far$/);
    expect(JSON.parse(readFileSync(path, "utf8")).pid).toBe(OTHER.pid);
  });

  /** Node's fs, with `name` throwing an error of `code` the first `times` calls. */
  const failing = (name, code, times = 1) => {
    let left = times;
    return {
      ...nodeFs,
      [name]: (...args) => {
        if (left-- > 0) throw Object.assign(new Error(`${code}: ${name}`), { code });
        return nodeFs[name](...args);
      },
    };
  };

  // Windows: a lock deleted while another process had it open stays "delete pending", and opening it fails with EPERM.
  for (const code of ["EPERM", "EACCES", "EBUSY"]) {
    it(`waits on a lock it can't read now (${code}), as on a held one, and takes it once it can`, async () => {
      writeOther();
      rmSync(path);
      const { said, options } = waiter(() => true);
      const fs = failing("readFileSync", code);
      expect(await acquire(path, { ...options, fs })).toEqual({ kind: "held" });
      expect(options.now() - NOW).toBe(2_000);
      expect(said).toEqual(["npm test: waiting for the run in ? (pid ?, since ?)"]);
      expect(JSON.parse(readFileSync(path, "utf8")).pid).toBe(process.pid);
    });

    it(`waits when creating the lock fails with ${code}, and takes it once it can`, async () => {
      const { options } = waiter(() => true);
      const fs = failing("openSync", code);
      expect(await acquire(path, { ...options, fs })).toEqual({ kind: "held" });
      expect(options.now() - NOW).toBe(2_000);
      expect(JSON.parse(readFileSync(path, "utf8")).pid).toBe(process.pid);
    });
  }

  it("runs without the queue when the lock can't be written (a full disk), and leaves no lock or file of its own behind", async () => {
    const { said, options } = waiter(() => true);
    const fs = failing("writeSync", "ENOSPC");
    expect(await acquire(path, { ...options, fs })).toEqual({ kind: "unwritable", code: "ENOSPC" });
    expect(readdirSync(dir)).toEqual([]);
    expect(said).toEqual([]);
  });

  it("creates the lock with its text in one step: a run stalled while writing holds nothing yet, and no file of its own stays", async () => {
    const { options } = waiter(() => true);
    let lockDuringWrite = null;
    const fs = {
      ...nodeFs,
      writeSync: (...args) => {
        lockDuringWrite = existsSync(path);
        return nodeFs.writeSync(...args);
      },
    };
    expect(await acquire(path, { ...options, fs })).toEqual({ kind: "held" });
    expect(lockDuringWrite).toBe(false);
    expect(readdirSync(dir)).toEqual(["lock"]);
    expect(JSON.parse(readFileSync(path, "utf8")).pid).toBe(process.pid);
  });

  // FAT32 and exFAT answer a hard link with EISDIR (measured on Windows 1.12.2026).
  for (const [code, why] of [
    ["EISDIR", "FAT"],
    ["EPERM", "a refusal with no lock there"],
  ]) {
    it(`creates the lock and then writes it where hard links fail (${code}: ${why})`, async () => {
      const { said, options } = waiter(() => true);
      const fs = failing("linkSync", code, Infinity);
      expect(await acquire(path, { ...options, fs })).toEqual({ kind: "held" });
      expect(readdirSync(dir)).toEqual(["lock"]);
      expect(JSON.parse(readFileSync(path, "utf8")).pid).toBe(process.pid);
      expect(said).toEqual([]);
    });
  }

  it("waits, and gives up at giveUpMs, on a stale lock it can never remove, instead of spinning", async () => {
    writeOther();
    const { said, options } = waiter(() => false);
    let sleeps = 0;
    const sleep = async (ms) => {
      sleeps++;
      await options.sleep(ms);
    };
    // A loop that never sleeps never lets a test timeout fire: a cap on the reads ends it instead.
    let reads = 0;
    const fs = {
      ...failing("rmSync", "EPERM", Infinity),
      readFileSync: (...args) => {
        if (++reads > 1_000) throw new Error("spinning: 1,000 reads of the lock");
        return nodeFs.readFileSync(...args);
      },
    };
    expect(await acquire(path, { ...options, sleep, fs, giveUpMs: 10_000 })).toEqual({ kind: "timeout" });
    expect(sleeps).toBe(5);
    expect(said).toEqual([`npm test: waiting for the run in ${OTHER.cwd} (pid ${OTHER.pid}, since ${OTHER.startedAt})`]);
    expect(JSON.parse(readFileSync(path, "utf8")).pid).toBe(OTHER.pid);
  });

  it("takes over a stale lock once it can remove it", async () => {
    writeOther();
    const { options } = waiter(() => false);
    const fs = failing("rmSync", "EPERM", 2);
    expect(await acquire(path, { ...options, fs })).toEqual({ kind: "held" });
    expect(options.now() - NOW).toBe(4_000);
    expect(JSON.parse(readFileSync(path, "utf8")).pid).toBe(process.pid);
  });

  it("takes over an empty lock a killed run left once nobody touched it for two minutes", async () => {
    writeFileSync(path, "");
    const at = new Date(NOW - STALE_MS - 1);
    utimesSync(path, at, at);
    const { said, options } = waiter(() => true);
    expect(await acquire(path, options)).toEqual({ kind: "held" });
    expect(said).toEqual([]);
  });

  it("release leaves a lock it can't read now alone", () => {
    writeFileSync(path, JSON.stringify({ ...OTHER, pid: process.pid }));
    release(path, failing("readFileSync", "EPERM"));
    expect(existsSync(path)).toBe(true);
  });
});
