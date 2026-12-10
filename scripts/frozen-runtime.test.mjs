import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const script = fileURLToPath(new URL("./frozen-runtime.mjs", import.meta.url));
const folders = [];
afterEach(() => folders.splice(0).forEach((folder) => rmSync(folder, { recursive: true, force: true })));

/** A record file of runtime `n` holding `content` (none when undefined). */
function record(n, content) {
  const folder = mkdtempSync(join(tmpdir(), "frozen-runtime-"));
  folders.push(folder);
  const file = join(folder, `runtime-${n}.json`);
  if (content !== undefined) writeFileSync(file, typeof content === "string" ? content : `${JSON.stringify(content)}\n`);
  return file;
}
const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });
const IOS_BUILD = { fingerprints: { ios: "ios-fp" }, builds: { ios: { commit: "1111111", built: "2026-11-25T18:11:35+01:00" } } };

describe("frozen-runtime.mjs", () => {
  it("refuses an update for a frozen platform, naming the record and the rule", () => {
    const result = run(record(5, { ...IOS_BUILD, frozen: { ios: true } }), "ios");
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("runtime 5's ios binaries are frozen (frozen.ios in runtime-5.json)");
    expect(result.stderr).toContain("docs/device-setup.md › Frozen runtimes");
  });

  it("passes a runtime that isn't frozen, another platform's freeze, and no record", () => {
    expect(run(record(6, IOS_BUILD), "ios")).toMatchObject({ status: 0, stderr: "" });
    expect(run(record(5, { ...IOS_BUILD, frozen: { android: true } }), "ios").status).toBe(0);
    expect(run(record(5, { ...IOS_BUILD, frozen: { ios: "yes" } }), "ios").status).toBe(0);
    expect(run(record(7), "ios")).toMatchObject({ status: 0, stderr: "" });
  });

  it("fails on a record it can't read and on wrong arguments", () => {
    expect(run(record(5, "{"), "ios").status).toBe(1);
    expect(run(record(5, IOS_BUILD), "web").status).toBe(2);
    expect(run(record(5, IOS_BUILD)).status).toBe(2);
  });
});
