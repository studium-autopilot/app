import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { checklist, ciProblem, existingArtifacts, fingerprintProblems, parseFingerprints, versionProblem } from "./release-train.mjs";

const root = mkdtempSync(join(tmpdir(), "sa-release-train-unit-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const COMMIT = "0123456789abcdef0123456789abcdef01234567";
const OTHER = "fedcba9876543210fedcba9876543210fedcba98";
const store = (version, step = "package", commit = OTHER) => ({ channel: "windows-store", step, version, commit, at: "x" });

describe("train gates", () => {
  it("passes Checks once a run on the commit passed, and refuses a running, failed or missing one", () => {
    const run = (status, conclusion) => ({ status, conclusion, url: `https://github.com/x/runs/${status}-${conclusion}` });
    expect(ciProblem([run("completed", "failure"), run("completed", "success")], "0123456")).toBeNull();
    expect(ciProblem([run("in_progress", "")], "0123456")).toBe("Checks is still running on 0123456 (https://github.com/x/runs/in_progress-): train once it passed");
    expect(ciProblem([run("completed", "failure")], "0123456")).toContain("Checks failed on 0123456");
    expect(ciProblem([run("completed", "cancelled")], "0123456")).toContain("cancelled");
    expect(ciProblem([], "0123456")).toContain("Checks never ran on 0123456");
  });

  it("refuses a version not higher than every other commit's build, Store package or APK, while allowing the same commit to resume", () => {
    expect(versionProblem("1.0.3", [], COMMIT)).toBeNull();
    expect(versionProblem("1.0.10", [store("1.0.9"), store("1.0.2", "submitted")], COMMIT)).toBeNull();
    expect(versionProblem("1.0.3", [store("1.0.3", "submitted")], COMMIT)).toContain("version 1.0.3 isn't higher than 1.0.3");
    expect(versionProblem("1.0.3", [store("1.0.4")], COMMIT)).toContain("Raise it, land it on main");
    expect(versionProblem("1.0.5", [{ channel: "ios-binary", version: "1.0.5", commit: OTHER }], COMMIT)).toContain("isn't higher than 1.0.5");
    expect(versionProblem("1.0.5", [{ channel: "apk", version: "1.0.5", commit: OTHER }], COMMIT)).toContain("isn't higher than 1.0.5");
    // Resuming the same commit after a partial run (e.g. iOS & Android already built, Windows pending) passes.
    expect(
      versionProblem(
        "1.0.5",
        [
          store("1.0.4", "package", OTHER),
          { channel: "ios-binary", version: "1.0.5", commit: COMMIT },
          { channel: "android-binary", version: "1.0.5", commit: COMMIT },
        ],
        COMMIT,
      ),
    ).toBeNull();
    expect(versionProblem("1.0.3", [{ channel: "ios-ota", version: "1.0.9", commit: OTHER }], COMMIT)).toBeNull();
  });

  const printed = (ios, android) =>
    [
      "exported 0123456 to /x",
      `ios: runtime 6, fingerprint aaa (${ios})`,
      `android: runtime a2, fingerprint bbb (${android})`,
      "combined: runtime 6, fingerprint ccc (no build recorded)",
    ].join("\n");

  it("passes when each platform matches its runtime's build or is a brand-new runtime with no build yet", () => {
    const found = parseFingerprints(printed("the build's", "no build recorded"));
    expect(found).toEqual({
      ios: { runtime: "6", fingerprint: "aaa", state: "the build's" },
      android: { runtime: "a2", fingerprint: "bbb", state: "no build recorded" },
    });
    expect(fingerprintProblems(found)).toEqual([]);
  });

  it("refuses when native code changed on an already-built runtime or a legacy record lacks a platform fingerprint", () => {
    expect(fingerprintProblems(parseFingerprints(printed("the build's is zzz: native code changed", "the build's")))).toEqual([
      "iOS: native code changed since runtime 6's build (the build's is zzz: native code changed): raise RUNTIME_VERSION in " +
        "apps/mobile/app.config.ts, land it and train that commit",
    ]);
    expect(fingerprintProblems(parseFingerprints(printed("the record has no fingerprint of this platform", "the build's")))).toEqual([
      "iOS: runtime 6's record is from before the fingerprints were per platform: add fingerprints.ios as docs/device-setup.md › " +
        "Runtime versions says (no new build), then train",
    ]);
    expect(fingerprintProblems(parseFingerprints("ios: runtime 6, fingerprint aaa (the build's)"))).toEqual([
      "Android: release.sh fingerprint printed no line for it",
    ]);
  });
});

describe("existingArtifacts", () => {
  it("finds already-built artifacts for the same commit and version, verifying files on disk", () => {
    const artifacts = join(root, "artifacts");
    const recordsDir = join(artifacts, "builds");
    mkdirSync(recordsDir, { recursive: true });
    mkdirSync(join(artifacts, "android"), { recursive: true });
    mkdirSync(join(artifacts, "desktop"), { recursive: true });
    writeFileSync(join(artifacts, "android", "studium-autopilot-6-01234567.apk"), "apk");
    writeFileSync(join(artifacts, "desktop", "Studium-Autopilot-1.0.5-0123456789.appx"), "appx");
    const ledger = [
      { channel: "ios-binary", runtime: "7", build: "16", version: "1.0.5", commit: COMMIT },
      { channel: "android-binary", runtime: "a3", versionCode: "6", version: "1.0.5", commit: COMMIT },
      { channel: "windows-store", step: "package", version: "1.0.5", commit: COMMIT, file: "Studium-Autopilot-1.0.5-0123456789.appx" },
    ];
    expect(existingArtifacts({ recordsDir, commit: COMMIT, version: "1.0.5", ledger })).toEqual({
      ios: { build: "16", runtime: "7" },
      android: { versionCode: 6, runtime: "a3", apkFile: join(artifacts, "android", "studium-autopilot-6-01234567.apk") },
      windows: { file: "Studium-Autopilot-1.0.5-0123456789.appx", appx: join(artifacts, "desktop", "Studium-Autopilot-1.0.5-0123456789.appx") },
    });
    expect(existingArtifacts({ recordsDir, commit: OTHER, version: "1.0.5", ledger })).toEqual({
      ios: undefined,
      android: undefined,
      windows: undefined,
    });
  });
});

describe("train checklist", () => {
  const base = {
    version: "1.0.5",
    commit: COMMIT,
    iosBuild: "16",
    appx: "C:/a/Studium-Autopilot-1.0.5-0123456789.appx",
    sha256: "ab".repeat(32),
    ledger: [],
    dryRun: false,
  };

  it("orders testing in Philip's TestFlight first, then promoting App Store, Partner Center and public APK together", () => {
    const android = { versionCode: 6, commit: COMMIT };
    const text = checklist({ ...base, android, apkFile: "D:/art/android/studium-autopilot-6-01234567.apk", apkSha256: "cd".repeat(32) }).join("\n");
    expect(text).toContain("1. Test 1.0.5 first (Philip only):");
    expect(text).toContain("TestFlight: install and test 1.0.5 (build 16)");
    expect(text).toContain("2. Promote 1.0.5 to all platforms together once tested:");
    expect(text).toContain("App Store Connect: submit build 16 (1.0.5) for App Store release.");
    expect(text).toContain("Partner Center: upload C:/a/Studium-Autopilot-1.0.5-0123456789.appx");
    expect(text).toContain("scripts/release.sh record windows-store Studium-Autopilot-1.0.5-0123456789.appx");
    expect(text).toContain("Public APK: publish D:/art/android/studium-autopilot-6-01234567.apk (versionCode 6)");
    expect(text).toContain("scripts/release.sh record apk 6 <its URL>");
    expect(text).toContain("no OTA update was published");
  });

  it("omits already-submitted Store or published APK steps, and marks dry runs", () => {
    const android = { versionCode: 6, commit: COMMIT };
    const ledger = [
      { channel: "windows-store", step: "submitted", version: "1.0.5", commit: COMMIT },
      { channel: "apk", versionCode: "6", version: "1.0.5", commit: COMMIT },
    ];
    const done = checklist({ ...base, android, ledger }).join("\n");
    expect(done).not.toContain("Partner Center");
    expect(done).not.toContain("Public APK");
    expect(checklist({ ...base, dryRun: true }).join("\n")).toContain("(dry run: a real train would ask for this)");
  });
});
