import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { appendEntry, entryProblem, latest, LEDGER_FILE, readLedger } from "./release-ledger.mjs";

const root = mkdtempSync(join(tmpdir(), "sa-release-ledger-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));
let count = 0;
const fresh = () => join(root, `case-${++count}`);

const COMMIT = "0123456789abcdef0123456789abcdef01234567";
const SHA = "ab".repeat(32);
const store = { channel: "windows-store", step: "package", version: "1.0.3", commit: COMMIT, file: "Studium-Autopilot-1.0.3-0123456789.appx", sha256: SHA };

describe("release ledger", () => {
  it("appends one line per entry with its time, and reads them back oldest first", () => {
    const dir = fresh();
    expect(readLedger(dir)).toEqual([]);
    appendEntry(dir, store, "2026-12-07T10:00:00.000Z");
    appendEntry(dir, { channel: "ios-ota", runtime: "6", updateId: "9c4688aa-fb89-442e-8501-a295876725da", version: "1.0.3", commit: COMMIT }, "2026-12-07T11:00:00.000Z");
    const lines = readFileSync(join(dir, LEDGER_FILE), "utf8").split("\n");
    expect(lines).toHaveLength(3);
    expect(JSON.parse(lines[0])).toEqual({ channel: "windows-store", at: "2026-12-07T10:00:00.000Z", ...store });
    expect(readLedger(dir).map((entry) => entry.channel)).toEqual(["windows-store", "ios-ota"]);
  });

  it.each([
    [{ ...store, channel: "play" }, 'channel must be one of'],
    [{ ...store, commit: "0123456" }, 'commit "0123456" isn\'t one of windows-store\'s'],
    [{ ...store, version: "1.0" }, 'version "1.0" isn\'t'],
    [{ ...store, step: "live" }, 'step "live" isn\'t'],
    [{ ...store, sha256: undefined }, "windows-store needs sha256"],
    [{ ...store, note: "by hand" }, "windows-store has no field note"],
    [{ channel: "apk", version: "1.0.3", commit: COMMIT, versionCode: "0", url: "https://x/a.apk", sha256: SHA }, 'versionCode "0"'],
    [{ channel: "android-ota", version: "1.0.3", commit: COMMIT, runtime: "6", updateId: "9c4688aa-fb89-442e-8501-a295876725da" }, 'runtime "6"'],
    [{ channel: "apk", version: "1.0.3", commit: COMMIT, versionCode: "5", url: "http://x/a.apk", sha256: SHA }, 'url "http://x/a.apk"'],
  ])("refuses %j before writing anything", (entry, message) => {
    const dir = fresh();
    expect(entryProblem(entry)).toContain(message);
    expect(() => appendEntry(dir, entry)).toThrow(message);
    expect(existsSync(join(dir, LEDGER_FILE))).toBe(false);
  });

  it("refuses to read a ledger with a line that isn't one, naming the line", () => {
    const dir = fresh();
    appendEntry(dir, store);
    writeFileSync(join(dir, LEDGER_FILE), `${readFileSync(join(dir, LEDGER_FILE), "utf8")}{"channel":"apk"}\n`);
    expect(() => readLedger(dir)).toThrow(`${LEDGER_FILE}:2: apk needs version`);
    writeFileSync(join(dir, LEDGER_FILE), "not json\n");
    expect(() => readLedger(dir)).toThrow(`${LEDGER_FILE}:1 isn't JSON`);
  });

  it("finds the newest line of a channel that fits", () => {
    const entries = [store, { ...store, version: "1.0.4" }, { ...store, version: "1.0.5", step: "submitted" }];
    expect(latest(entries, "windows-store").version).toBe("1.0.5");
    expect(latest(entries, "windows-store", (entry) => entry.step === "package").version).toBe("1.0.4");
    expect(latest(entries, "apk")).toBeUndefined();
  });

  it("adds a line from the command line, field by field, and refuses a malformed pair", async () => {
    const dir = fresh();
    const script = fileURLToPath(new URL("release-ledger.mjs", import.meta.url));
    const run = (args) =>
      new Promise((resolve) =>
        execFile(process.execPath, [script, dir, ...args], { encoding: "utf8" }, (error, stdout, stderr) => resolve({ code: error ? error.code : 0, stdout, stderr })),
      );
    const added = await run(["add", "android-binary", "runtime=a2", "versionCode=5", "version=1.0.3", `commit=${COMMIT}`]);
    expect(added.code).toBe(0);
    expect(JSON.parse(added.stdout)).toMatchObject({ channel: "android-binary", runtime: "a2", versionCode: "5" });
    expect((await run(["add", "apk", "versionCode"])).stderr).toContain('"versionCode" isn\'t <field>=<value>');
    expect(readLedger(dir)).toHaveLength(1);
    expect((await run(["list"])).stdout.trim().split("\n")).toHaveLength(1);
  });
});
