import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { removeCreatedFolders } from "./refusedFolder";

let base: string;
beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), "sa-refused-"));
});
afterEach(() => rmSync(base, { recursive: true, force: true }));

describe("after a refused start, the folder Chromium made for --user-data-dir", () => {
  it("goes, with the parents it made, up to the first folder that holds anything", () => {
    writeFileSync(join(base, "keep.txt"), "x");
    const made = join(base, "a", "b", "c");
    mkdirSync(made, { recursive: true });
    expect(removeCreatedFolders(made, Date.now() - 1_000)).toBe(3);
    expect(existsSync(join(base, "a"))).toBe(false);
    expect(existsSync(join(base, "keep.txt"))).toBe(true);
  });

  it("stays when it was there before the start", () => {
    const old = join(base, "old");
    mkdirSync(old);
    expect(removeCreatedFolders(old, Date.now() + 60_000)).toBe(0);
    expect(existsSync(old)).toBe(true);
  });

  it("stays when it holds anything, and so do its parents", () => {
    const made = join(base, "a", "b");
    mkdirSync(made, { recursive: true });
    writeFileSync(join(made, "Local State"), "{}");
    expect(removeCreatedFolders(made, Date.now() - 1_000)).toBe(0);
    expect(existsSync(join(made, "Local State"))).toBe(true);
  });

  it("leaves a file of that name and a missing path alone", () => {
    const file = join(base, "file");
    writeFileSync(file, "x");
    expect(removeCreatedFolders(file, 0)).toBe(0);
    expect(existsSync(file)).toBe(true);
    expect(removeCreatedFolders(join(base, "missing"), 0)).toBe(0);
  });
});
