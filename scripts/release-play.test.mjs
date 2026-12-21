import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { appendEntry, entryProblem, readLedger } from "./release-ledger.mjs";
import { playEntry } from "./release-record.mjs";
import { alignmentSummary, ledgerRows } from "./release-status.mjs";
import { checklist, existingArtifacts, versionProblem } from "./release-train.mjs";

const dirs = [];
const makeDir = () => {
  const dir = mkdtempSync(join(tmpdir(), "sa-play-test-"));
  dirs.push(dir);
  return dir;
};

afterEach(() => {
  while (dirs.length) rmSync(dirs.pop(), { recursive: true, force: true });
});

const SHA = "a".repeat(64);
const COMMIT_1 = "1".repeat(40);
const COMMIT_2 = "2".repeat(40);

describe("google-play release channel", () => {
  it("validates google-play ledger entries and preserves apk compatibility", () => {
    expect(
      entryProblem({
        channel: "google-play",
        version: "1.0.9",
        commit: COMMIT_1,
        versionCode: "5",
        track: "production",
        sha256: SHA,
      }),
    ).toBeNull();
    expect(
      entryProblem({
        channel: "google-play",
        version: "1.0.9",
        commit: COMMIT_1,
        versionCode: "5",
        track: "closed",
        sha256: SHA,
      }),
    ).toBeNull();
    expect(
      entryProblem({
        channel: "google-play",
        version: "1.0.9",
        commit: COMMIT_1,
        versionCode: "5",
        track: "beta",
        sha256: SHA,
      }),
    ).toMatch(/track/);
    expect(
      entryProblem({
        channel: "apk",
        version: "1.0.8",
        commit: COMMIT_1,
        versionCode: "4",
        url: "https://example.org/app.apk",
        sha256: SHA,
      }),
    ).toBeNull();
  });

  it("builds a google-play ledger entry from the build record and AAB file", () => {
    const root = makeDir();
    const recordsDir = join(root, "builds");
    const androidDir = join(root, "android");
    mkdirSync(recordsDir, { recursive: true });
    mkdirSync(androidDir, { recursive: true });
    writeFileSync(
      join(recordsDir, "runtime-a4.json"),
      JSON.stringify({ builds: { android: { commit: COMMIT_1, versionCode: 5 } } }),
    );
    writeFileSync(join(androidDir, "studium-autopilot-5-1111111.aab"), "aab-bytes");

    const entry = playEntry(recordsDir, "5", "closed", () => "1.0.9");
    expect(entry).toMatchObject({
      channel: "google-play",
      version: "1.0.9",
      commit: COMMIT_1,
      versionCode: "5",
      track: "closed",
    });
    expect(entry.sha256).toMatch(/^[0-9a-f]{64}$/);
    appendEntry(recordsDir, entry, "2026-12-21T12:00:00Z");
    expect(readLedger(recordsDir)).toHaveLength(1);
  });

  it("switches release-status alignment and rows to Google Play once recorded", () => {
    const asc = {
      versions: [
        {
          versionString: "1.0.9",
          state: "READY_FOR_SALE",
          build: { number: "9", uploadedDate: "2026-12-21T10:00:00Z" },
        },
      ],
      newest: { version: "1.0.9", number: "9" },
    };
    const prePlay = [
      {
        channel: "windows-store",
        step: "submitted",
        version: "1.0.9",
        commit: COMMIT_1,
        file: "Studium-Autopilot-1.0.9-1111111.appx",
        sha256: SHA,
        at: "2026-12-21T10:00:00Z",
      },
      {
        channel: "apk",
        version: "1.0.9",
        commit: COMMIT_1,
        versionCode: "5",
        url: "https://example.org/a.apk",
        sha256: SHA,
        at: "2026-12-21T10:00:00Z",
      },
    ];
    expect(alignmentSummary(asc, prePlay)).toBe("alignment: aligned on 1.0.9 (App Store, Windows Store, Android APK)");

    const stagedPlay = [
      ...prePlay,
      {
        channel: "google-play",
        version: "1.0.9",
        commit: COMMIT_1,
        versionCode: "5",
        track: "closed",
        sha256: SHA,
        at: "2026-12-21T11:00:00Z",
      },
    ];
    expect(alignmentSummary(asc, stagedPlay)).toMatch(/diverged.*Google Play none/);
    expect(ledgerRows(stagedPlay)[1]).toMatchObject({
      channel: "Google Play",
      note: expect.stringContaining("closed track 1.0.9"),
    });

    const prodPlay = [
      ...stagedPlay,
      {
        channel: "google-play",
        version: "1.0.9",
        commit: COMMIT_1,
        versionCode: "5",
        track: "production",
        sha256: SHA,
        at: "2026-12-21T12:00:00Z",
      },
    ];
    expect(alignmentSummary(asc, prodPlay)).toBe("alignment: aligned on 1.0.9 (App Store, Windows Store, Google Play)");
    expect(ledgerRows(prodPlay)[1]).toMatchObject({ channel: "Google Play", version: "1.0.9" });
  });

  it("enforces version monotonicity and checklist steps for google-play", () => {
    const ledger = [
      {
        channel: "google-play",
        version: "1.0.9",
        commit: COMMIT_1,
        versionCode: "5",
        track: "production",
        sha256: SHA,
      },
    ];
    expect(versionProblem("1.0.9", ledger, COMMIT_2)).toMatch(/isn't higher than 1.0.9/);
    expect(versionProblem("1.0.10", ledger, COMMIT_2)).toBeNull();

    const lines = checklist({
      version: "1.0.10",
      commit: COMMIT_2,
      iosBuild: "10",
      appx: "artifacts/desktop/Studium-Autopilot-1.0.10-2222222.appx",
      sha256: SHA,
      ledger,
      android: { versionCode: 6, runtime: "a4" },
      aabFile: "artifacts/android/studium-autopilot-6-2222222.aab",
      aabSha256: SHA,
      dryRun: false,
    });
    expect(lines.join("\n")).toContain("Google Play Console: upload artifacts/android/studium-autopilot-6-2222222.aab");
    expect(lines.join("\n")).toContain("scripts/release.sh record google-play 6 production");
  });

  it("promotes an older versionCode from android-binary ledger history and matches commit-specific AAB files", () => {
    const root = makeDir();
    const recordsDir = join(root, "builds");
    const androidDir = join(root, "android");
    mkdirSync(recordsDir, { recursive: true });
    mkdirSync(androidDir, { recursive: true });
    // Build 5 recorded in ledger; later build 6 overwrites runtime-a4.json.
    appendEntry(
      recordsDir,
      { channel: "android-binary", runtime: "a4", version: "1.0.9", commit: COMMIT_1, versionCode: "5" },
      "2026-12-20T10:00:00Z",
    );
    appendEntry(
      recordsDir,
      { channel: "android-binary", runtime: "a4", version: "1.0.10", commit: COMMIT_2, versionCode: "6" },
      "2026-12-21T10:00:00Z",
    );
    writeFileSync(
      join(recordsDir, "runtime-a4.json"),
      JSON.stringify({ builds: { android: { commit: COMMIT_2, versionCode: 6 } } }),
    );
    // Stale AAB from an aborted build of another commit sorts before COMMIT_1's AAB.
    writeFileSync(join(androidDir, "studium-autopilot-5-0000000.aab"), "wrong-commit-aab");
    writeFileSync(join(androidDir, "studium-autopilot-5-1111111.aab"), "right-commit-aab");

    const entry = playEntry(recordsDir, "5", "production", () => "1.0.9");
    expect(entry.commit).toBe(COMMIT_1);
    expect(entry.versionCode).toBe("5");
    expect(entry.track).toBe("production");

    const artifacts = existingArtifacts({
      recordsDir,
      commit: COMMIT_1,
      version: "1.0.9",
      ledger: readLedger(recordsDir),
    });
    expect(artifacts.android?.aabFile).toBe(join(androidDir, "studium-autopilot-5-1111111.aab"));
  });

  it("tracks Play tracks independently and requires the AAB before reusing an Android build on resume", () => {
    const ledger = [
      {
        channel: "android-binary",
        runtime: "a4",
        version: "1.0.9",
        commit: COMMIT_1,
        versionCode: "5",
        at: "2026-12-19T10:00:00Z",
      },
      {
        channel: "google-play",
        version: "1.0.9",
        commit: COMMIT_1,
        versionCode: "5",
        track: "production",
        sha256: SHA,
        at: "2026-12-19T11:00:00Z",
      },
      {
        channel: "android-binary",
        runtime: "a4",
        version: "1.0.11",
        commit: COMMIT_2,
        versionCode: "7",
        at: "2026-12-21T09:00:00Z",
      },
      {
        channel: "google-play",
        version: "1.0.11",
        commit: COMMIT_2,
        versionCode: "7",
        track: "internal",
        sha256: SHA,
        at: "2026-12-21T10:00:00Z",
      },
      {
        channel: "google-play",
        version: "1.0.10",
        commit: COMMIT_1,
        versionCode: "6",
        track: "closed",
        sha256: SHA,
        at: "2026-12-21T11:00:00Z",
      },
    ];
    const playRow = ledgerRows(ledger)[1];
    expect(playRow.note).toContain("closed track 1.0.10 (versionCode 6)");
    expect(playRow.note).toContain("internal track 1.0.11 (versionCode 7)");
    expect(playRow.note).not.toContain("not uploaded");

    // APK-only directory must not count as reusable Android build when AAB is missing.
    const root = makeDir();
    const recordsDir = join(root, "builds");
    const androidDir = join(root, "android");
    mkdirSync(recordsDir, { recursive: true });
    mkdirSync(androidDir, { recursive: true });
    writeFileSync(join(androidDir, "studium-autopilot-7-2222222.apk"), "apk-only");
    const resumed = existingArtifacts({ recordsDir, commit: COMMIT_2, version: "1.0.11", ledger });
    expect(resumed.android).toBeUndefined();
  });
});
