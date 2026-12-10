import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EXPORT_LIMIT, parseLimit, runLimited, shown, takeLock } from "./web-export.mjs";

const quiet = () => undefined;

describe("the export's limit", () => {
  it("reads seconds, the default when not given, null when malformed", () => {
    expect(parseLimit("5")).toBe(5);
    expect(parseLimit("0.5")).toBe(0.5);
    expect(parseLimit(undefined)).toBeUndefined();
    expect(parseLimit("")).toBeUndefined();
    expect(parseLimit("0")).toBeNull();
    expect(parseLimit("lang")).toBeNull();
    expect(EXPORT_LIMIT).toBeGreaterThan(130);
  });

  it("stops a command that runs past it, with what it started", async () => {
    // A child that starts a grandchild (as Expo starts Metro's workers) and never ends: both must go.
    const script =
      "const g = require('child_process').spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'inherit' });" +
      " console.log('grandchild ' + g.pid); setInterval(() => {}, 1000);";
    const lines = [];
    const started = Date.now();
    const run = await runLimited([process.execPath, "-e", script], { cwd: process.cwd(), env: process.env, limit: 1.5, log: (line) => lines.push(line), logError: quiet });
    expect(run.timedOut).toBe(true);
    expect(Date.now() - started).toBeLessThan(10_000);
    const grandchild = Number(/grandchild (\d+)/.exec(lines.join("\n"))?.[1]);
    expect(grandchild).toBeGreaterThan(0);
    const alive = () => {
      try {
        process.kill(grandchild, 0);
        return true;
      } catch {
        return false;
      }
    };
    for (let i = 0; i < 20 && alive(); i++) await new Promise((done) => setTimeout(done, 100));
    expect(alive()).toBe(false);
  });

  it("passes on a command's lines and its exit status within the limit", async () => {
    const lines = [];
    const run = await runLimited([process.execPath, "-e", "console.log('Web Bundled 4808ms'); process.exit(3)"], {
      cwd: process.cwd(),
      env: process.env,
      limit: 30,
      log: (line) => lines.push(line),
      logError: quiet,
    });
    expect(run).toMatchObject({ status: 3, timedOut: false });
    expect(lines).toEqual(["  expo: Web Bundled 4808ms"]);
  });
});

describe("Expo's lines", () => {
  it("shows progress, leaves out the list of every file written", () => {
    expect(shown("Web Bundled 4808ms node_modules\\expo-router\\entry.js (1831 modules)")).toBe(true);
    expect(shown("Exported: ../../artifacts/web/export")).toBe(true);
    expect(shown("index.html (1.4KB)")).toBe(false);
    expect(shown("_expo/static/js/web/entry-3f1c.js (2.1 MB)")).toBe(false);
    expect(shown("..\\..\\node_modules\\expo-router\\assets\\file.19eeb73b.png (138B)")).toBe(false);
    expect(shown("..\\..\\node_modules\\x\\clear-icon.c94f.png (4 variations | 425B)")).toBe(false);
    expect(shown("   ")).toBe(false);
  });
});

describe("the checkout's export lock", () => {
  const fresh = () => join(mkdtempSync(join(tmpdir(), "web-export-")), "export.lock");

  it("is taken by one process at a time and released", async () => {
    const lock = fresh();
    const release = await takeLock(lock, { waitLimit: 0, log: quiet });
    expect(JSON.parse(readFileSync(join(lock, "owner.json"), "utf8")).pid).toBe(process.pid);
    release();
    expect(existsSync(lock)).toBe(false);
  });

  it("is taken in a checkout that has no export folder yet", async () => {
    const lock = join(mkdtempSync(join(tmpdir(), "web-export-")), "artifacts", "web", "export.lock");
    const release = await takeLock(lock, { waitLimit: 0, log: quiet });
    expect(existsSync(join(lock, "owner.json"))).toBe(true);
    release();
  });

  it("waits while a live process holds it, saying so, and gives up after the wait's limit", async () => {
    const lock = fresh();
    const holder = spawn(process.execPath, ["-e", "setTimeout(() => {}, 30000)"]);
    try {
      mkdirSync(lock);
      writeFileSync(join(lock, "owner.json"), JSON.stringify({ pid: holder.pid, since: "2026-11-30T10:00:00.000Z" }));
      let clock = 0;
      const lines = [];
      const waiting = takeLock(lock, { waitLimit: 20_000, log: (line) => lines.push(line), now: () => clock, sleep: async (ms) => void (clock += ms) });
      await expect(waiting).rejects.toThrow(`gave up after 21 s waiting for the export of pid ${holder.pid} in this checkout`);
      expect(lines[0]).toBe(`  waiting for another --build in this checkout (pid ${holder.pid}, since 2026-11-30T10:00:00.000Z), 0 s so far …`);
      expect(lines.length).toBe(2);
    } finally {
      holder.kill();
    }
  });

  it("takes over a lock whose owner is gone", async () => {
    const lock = fresh();
    const gone = spawn(process.execPath, ["-e", ""]);
    await new Promise((done) => gone.on("exit", done));
    mkdirSync(lock);
    writeFileSync(join(lock, "owner.json"), JSON.stringify({ pid: gone.pid, since: "2026-11-30T10:00:00.000Z" }));
    const lines = [];
    const release = await takeLock(lock, { waitLimit: 0, log: (line) => lines.push(line), sleep: async () => undefined });
    expect(lines[0]).toMatch(`taking over the export lock of pid ${gone.pid}, which is gone`);
    release();
  });
});
