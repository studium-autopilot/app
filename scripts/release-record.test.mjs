import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { apkEntry, storeEntry } from "./release-record.mjs";

const root = mkdtempSync(join(tmpdir(), "sa-release-record-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));
const COMMIT = "0123456789abcdef0123456789abcdef01234567";
const sha = (text) => createHash("sha256").update(text).digest("hex");

// The main checkout's artifacts folder as the scripts leave it: the records, the Store package, the Android release.
const artifacts = join(root, "artifacts");
const records = join(artifacts, "builds");
mkdirSync(records, { recursive: true });
mkdirSync(join(artifacts, "desktop"));
mkdirSync(join(artifacts, "android"));
writeFileSync(join(artifacts, "desktop", "Studium-Autopilot-1.0.3-0123456789.appx"), "package");
writeFileSync(join(artifacts, "android", "studium-autopilot-5-01234567.apk"), "apk");
writeFileSync(join(records, "runtime-a2.json"), JSON.stringify({ builds: { android: { commit: COMMIT, built: "2026-12-07T14:05:49+01:00", versionCode: 5 } } }));

describe("release-record.mjs", () => {
  it("records a Store package by its name in artifacts/desktop: version and commit from the name, its sha256", () => {
    const resolve = (short) => (COMMIT.startsWith(short) ? COMMIT : undefined);
    const entry = storeEntry(records, "Studium-Autopilot-1.0.3-0123456789.appx", resolve);
    expect(entry).toEqual({ channel: "windows-store", step: "submitted", version: "1.0.3", commit: COMMIT, file: "Studium-Autopilot-1.0.3-0123456789.appx", sha256: sha("package") });
    expect(storeEntry(records, join(artifacts, "desktop", "Studium-Autopilot-1.0.3-0123456789.appx"), resolve).commit).toBe(COMMIT);
  });

  it("refuses a package it can't find or whose name isn't dist:store's", () => {
    expect(() => storeEntry(records, "Studium-Autopilot-1.0.4-0123456789.appx")).toThrow("no package");
    writeFileSync(join(root, "renamed.appx"), "x");
    expect(() => storeEntry(records, join(root, "renamed.appx"))).toThrow("isn't named as dist:store names a package");
  });

  it("records an APK by its versionCode: the build record's commit, the file's sha256, the commit's version", () => {
    const entry = apkEntry(records, "5", "https://github.com/x/releases/download/1.0.3/a.apk", (commit) => (commit === COMMIT ? "1.0.3" : "?"));
    expect(entry).toEqual({ channel: "apk", version: "1.0.3", commit: COMMIT, versionCode: "5", url: "https://github.com/x/releases/download/1.0.3/a.apk", sha256: sha("apk") });
    expect(() => apkEntry(records, "6", "https://x", () => "1.0.3")).toThrow("no Android build with versionCode 6");
  });
});
