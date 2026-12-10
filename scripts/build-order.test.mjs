import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { buildOrderProblem, builtRuntimes, nextVersionCode } from "./build-order.mjs";

const script = fileURLToPath(new URL("./build-order.mjs", import.meta.url));
const folders = [];
afterEach(() => folders.splice(0).forEach((folder) => rmSync(folder, { recursive: true, force: true })));

/** An iOS build's record as release.sh writes it. */
const ios = { commit: "c", fingerprints: { ios: "f" }, built: "2026-12-05T00:00:00+01:00" };

/** A records folder with `runtime-<n>.json` for each of `runtimes`, as release.sh leaves it. */
function records(...runtimes) {
  const folder = mkdtempSync(join(tmpdir(), "build-order-"));
  folders.push(folder);
  for (const runtime of runtimes) writeFileSync(join(folder, `runtime-${runtime}.json`), `${JSON.stringify(ios)}\n`);
  return folder;
}

const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });

describe("the build order", () => {
  it("lets a build of the newest runtime or a later one go", () => {
    expect(buildOrderProblem("5", [1, 2, 3, 4, 5])).toBeNull();
    expect(buildOrderProblem("6", [4, 5])).toBeNull();
    expect(buildOrderProblem("1", [])).toBeNull();
  });

  it("refuses an older runtime than one TestFlight has, as build 6 (runtime 4) went over 1.0.0 (5) on 24.11.", () => {
    expect(buildOrderProblem("4", [3, 4, 5])).toMatch(/^runtime 4 is older than runtime 5, which TestFlight already has/);
    expect(buildOrderProblem("4", [3, 4, 5], true)).toBeNull();
  });

  it("compares numbers, not text, and refuses a runtime it can't compare", () => {
    expect(buildOrderProblem("9", [10])).toMatch(/older than runtime 10/);
    expect(buildOrderProblem("10", [9])).toBeNull();
    expect(buildOrderProblem("5a", [4])).toMatch(/isn't a whole number/);
  });

  it("reads only the record files named for a numbered runtime", () => {
    const names = ["runtime-4.json", "runtime-12.json", "runtime-5.json.bak", "README.md", "runtime-x.json"];
    expect(builtRuntimes(names.map((name) => ({ name, record: ios })), "ios")).toEqual([4, 12]);
  });

  it("counts only the platform's own builds; a record from before per-platform fingerprints is an iOS build", () => {
    const files = [
      { name: "runtime-5.json", record: { commit: "c", fingerprint: "both", built: "b" } },
      { name: "runtime-6.json", record: { commit: "c", fingerprint: "both", fingerprints: { ios: "f" }, built: "b" } },
      { name: "runtime-a7.json", record: { fingerprints: { android: "f" }, builds: { android: { commit: "c", versionCode: 1 } } } },
      { name: "runtime-8.json", record: {} },
    ];
    expect(builtRuntimes(files, "ios")).toEqual([5, 6]);
    expect(builtRuntimes(files, "android")).toEqual([7]);
  });

  it("orders Android's runtimes by their number, a<n>, and refuses one of the other platform's form", () => {
    expect(buildOrderProblem("a2", [1, 2], false, "android")).toBeNull();
    expect(buildOrderProblem("a10", [9], false, "android")).toBeNull();
    expect(buildOrderProblem("a1", [2], false, "android")).toMatch(/^runtime a1 is older than runtime a2, which an Android build/);
    expect(buildOrderProblem("a1", [2], true, "android")).toBeNull();
    expect(buildOrderProblem("1", [], false, "android")).toMatch(/isn't a<number>/);
    expect(buildOrderProblem("a1", [], false, "ios")).toMatch(/isn't a whole number/);
  });
});

describe("the Android versionCode", () => {
  /** A record holding an Android build with `versionCode`, as release.sh writes it. */
  const android = (versionCode) => ({ fingerprints: { android: "f" }, builds: { android: { commit: "c", built: "b", versionCode } } });

  it("is one higher than every Android build recorded, in any runtime's record, and 1 for the first", () => {
    expect(nextVersionCode([])).toBe(1);
    expect(nextVersionCode([{ name: "runtime-6.json", record: ios }])).toBe(1);
    const files = [
      { name: "runtime-a1.json", record: android(7) },
      { name: "runtime-a2.json", record: android(3) },
      { name: "runtime-6.json", record: ios },
    ];
    expect(nextVersionCode(files)).toBe(8);
  });

  it("refuses to guess past an Android build recorded without a whole versionCode", () => {
    for (const versionCode of [undefined, 0, 2.5, "3"]) {
      expect(() => nextVersionCode([{ name: "runtime-a1.json", record: android(versionCode) }])).toThrow(/without a versionCode/);
    }
  });

  it("is printed for release.sh, higher with each build recorded and above a record's higher one", () => {
    const folder = records();
    const next = () => run(folder, "android", "a1");
    expect([next().status, next().stdout]).toEqual([0, "1\n"]);
    writeFileSync(join(folder, "runtime-a1.json"), `${JSON.stringify(android(1))}\n`);
    expect(next().stdout).toBe("2\n");
    writeFileSync(join(folder, "runtime-a1.json"), `${JSON.stringify(android(41))}\n`);
    expect(next().stdout).toBe("42\n");
    expect(run(folder, "android", "a0").status).toBe(1);
    expect(run(folder, "ios", "6").stdout).toBe("");
  });

  it("answers release.sh with its exit code and the reason", () => {
    const folder = records(4, 5);
    expect(run(folder, "ios", "5").status).toBe(0);
    const refused = run(folder, "ios", "4");
    expect([refused.status, refused.stderr]).toEqual([1, expect.stringContaining("--older-runtime")]);
    expect(run(folder, "ios", "4", "--older-runtime").status).toBe(0);
    expect(run(folder, "android", "a4").status).toBe(0);
    expect(run(join(folder, "missing"), "ios", "4").status).toBe(0);
    expect(run(folder, "ios", "4", "--force").status).toBe(2);
    expect(run(folder, "4").status).toBe(2);
  });

  it("fails on a record it can't read instead of skipping it", () => {
    const folder = records(5);
    writeFileSync(join(folder, "runtime-6.json"), "{ not json");
    expect(run(folder, "ios", "6").status).toBe(1);
  });
});
