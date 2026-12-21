import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { takeLock } from "./web-export.mjs";

const dirs = [];
afterEach(() => {
  while (dirs.length > 0) rmSync(dirs.pop(), { recursive: true, force: true });
});

describe("takeLock", () => {
  it("unregisters its process exit listener on release and ignores repeated releases", async () => {
    const dir = mkdtempSync(join(tmpdir(), "sa-lock-test-"));
    dirs.push(dir);
    const lock = join(dir, "export.lock");

    const before = process.listenerCount("exit");
    const release = await takeLock(lock, { waitLimit: 1000, log: () => undefined });
    expect(existsSync(lock)).toBe(true);
    expect(process.listenerCount("exit")).toBe(before + 1);

    release();
    expect(existsSync(lock)).toBe(false);
    expect(process.listenerCount("exit")).toBe(before);

    // A later exporter taking the same lock must not be disturbed by an extra release call.
    mkdirSync(lock);
    release();
    expect(existsSync(lock)).toBe(true);
  });
});
