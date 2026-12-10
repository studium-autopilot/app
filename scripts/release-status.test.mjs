import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { appendEntry } from "./release-ledger.mjs";
import { fetchManifest, joinNewest, joinVersions, manifestUrl } from "./release-sources.mjs";
import { alignmentSummary, ascRows, berlin, iosBuildOrigin, ledgerRows, otaRow, render, status } from "./release-status.mjs";

const root = mkdtempSync(join(tmpdir(), "sa-release-status-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const NEW = "1111111111111111111111111111111111111111";
const OLD = "2222222222222222222222222222222222222222";
const BUILD = "3333333333333333333333333333333333333333";
const SHA = "cd".repeat(32);
const manifest = (id, createdAt, version, commit) => ({
  id,
  createdAt,
  runtimeVersion: "6",
  extra: { expoClient: { version }, ...(commit ? { release: { commit, version } } : {}) },
});

describe("status rows", () => {
  it("reads the commit off a manifest that names it, marks frozen runtimes, and says unknown for one from before", () => {
    expect(otaRow("ios", "6", { manifest: manifest("9c4688aa-x", "2026-12-07T12:18:12Z", "1.0.3", NEW) })).toEqual({
      channel: "iOS OTA, runtime 6",
      version: "1.0.3",
      commit: NEW,
      date: "2026-12-07T12:18:12Z",
      note: "update 9c4688aa",
    });
    const before = otaRow("ios", "5", { manifest: manifest("02ab4e4b-x", "2026-12-06T14:02:21Z", "1.0.0") }, true);
    expect(before).toMatchObject({ version: "1.0.0", commit: undefined, date: "2026-12-06T14:02:21Z" });
    expect(before.note).toContain("frozen, ");
    expect(before.note).toContain("unknown commit");
    expect(otaRow("android", "a2", { none: true })).toEqual({ channel: "Android OTA, runtime a2", note: "none published" });
    expect(otaRow("android", "a2", { error: "HTTP 500" }).note).toBe("HTTP 500");
  });

  it("finds an iOS build's commit in the ledger, else in the one record written within the hour after its upload", () => {
    const records = [
      { name: "runtime-6.json", record: { builds: { ios: { commit: BUILD, built: "2026-11-30T23:52:08+01:00" } } } },
      { name: "runtime-5.json", record: { commit: OLD, built: "2026-11-25T18:11:35+01:00", fingerprint: "x" } },
      { name: "runtime-a2.json", record: { builds: { android: { commit: OLD, built: "2026-11-30T23:55:00+01:00", versionCode: 5 } } } },
    ];
    const ledger = [{ channel: "ios-binary", runtime: "7", build: "15", version: "1.0.3", commit: NEW, at: "x" }];
    expect(iosBuildOrigin("15", "2026-12-08T10:00:00Z", records, ledger)).toEqual({ commit: NEW, runtime: "7" });
    expect(iosBuildOrigin("11", "2026-11-30T14:50:16-08:00", records, ledger)).toEqual({ commit: BUILD, runtime: "6" });
    expect(iosBuildOrigin("9", "2026-11-25T08:50:00-08:00", records, ledger)).toEqual({ commit: OLD, runtime: "5" });
    // A record written before the upload, or hours after it, is another build's.
    expect(iosBuildOrigin("14", "2026-12-06T02:02:45-08:00", records, ledger)).toBeUndefined();
  });

  it("shows the App Store's newest version on sale and Philip's TestFlight with audience status", () => {
    const asc = {
      versions: [
        { versionString: "1.0.2", state: "WAITING_FOR_REVIEW", build: { number: "14", uploadedDate: "2026-12-06T02:02:45-08:00" } },
        { versionString: "1.0.1", state: "READY_FOR_SALE", build: { number: "11", uploadedDate: "2026-11-30T14:50:16-08:00" } },
      ],
      newest: { number: "14", version: "1.0.2", uploadedDate: "2026-12-06T02:02:45-08:00", processingState: "VALID", expired: false },
      groups: [{ name: "Team (Expo)", isInternalGroup: true, publicLinkEnabled: false, testerCount: 1 }],
    };
    const records = [{ name: "runtime-6.json", record: { builds: { ios: { commit: BUILD, built: "2026-11-30T23:52:08+01:00" } } } }];
    expect(ascRows(asc, records, [])).toEqual([
      { channel: "App Store", version: "1.0.1", commit: BUILD, date: "2026-11-30T14:50:16-08:00", note: "build 11, runtime 6, 1.0.2 WAITING_FOR_REVIEW" },
      { channel: "TestFlight (Philip)", version: "1.0.2", commit: undefined, date: "2026-12-06T02:02:45-08:00", note: "build 14, unknown commit, 1 internal group (1 tester)" },
    ]);
    const badAudience = { ...asc, groups: [{ name: "Beta", isInternalGroup: false, publicLinkEnabled: true, testerCount: 2 }] };
    expect(ascRows(badAudience, records, [])[1].note).toContain('WARNING: TestFlight has external group "Beta"');
    expect(ascRows({ error: "no key" }, records, [])).toEqual([{ channel: "App Store and TestFlight", note: "App Store Connect: no key" }]);
  });

  it("summarizes single-version alignment and flags divergence or audience warnings", () => {
    const solo = [{ name: "Team (Expo)", isInternalGroup: true, publicLinkEnabled: false, testerCount: 1 }];
    const alignedAsc = { versions: [{ versionString: "1.0.5", state: "READY_FOR_SALE" }], newest: { version: "1.0.5" }, groups: solo };
    const alignedLedger = [
      { channel: "windows-store", step: "submitted", version: "1.0.5", commit: NEW },
      { channel: "apk", version: "1.0.5", versionCode: "6", commit: NEW },
    ];
    expect(alignmentSummary(alignedAsc, alignedLedger)).toBe("alignment: aligned on 1.0.5 (App Store, Windows Store, Android APK)");
    expect(alignmentSummary({ ...alignedAsc, newest: { version: "1.0.6" } }, alignedLedger)).toBe(
      "alignment: aligned on 1.0.5 (App Store, Windows Store, Android APK) (TestFlight staging 1.0.6)",
    );
    expect(alignmentSummary({ versions: [{ versionString: "1.0.1", state: "READY_FOR_SALE" }], newest: { version: "1.0.5" }, groups: solo }, [])).toBe(
      "alignment: diverged — App Store 1.0.1, Windows Store none, Android APK none (TestFlight staging 1.0.5)",
    );
    expect(
      alignmentSummary({ ...alignedAsc, groups: [{ name: "Ext", isInternalGroup: false, publicLinkEnabled: false, testerCount: 1 }] }, alignedLedger),
    ).toContain('warning: TestFlight has external group "Ext"');
  });

  it("joins App Store Connect's answers as the API includes builds", () => {
    const versions = {
      data: [{ attributes: { versionString: "1.0.1", appStoreState: "READY_FOR_SALE" }, relationships: { build: { data: { type: "builds", id: "b" } } } }],
      included: [{ type: "builds", id: "b", attributes: { version: "11", uploadedDate: "2026-11-30T14:50:16-08:00" } }],
    };
    expect(joinVersions(versions)).toEqual([{ versionString: "1.0.1", state: "READY_FOR_SALE", build: { number: "11", uploadedDate: "2026-11-30T14:50:16-08:00" } }]);
    const builds = {
      data: [{ attributes: { version: "14", uploadedDate: "u", processingState: "VALID", expired: false }, relationships: { preReleaseVersion: { data: { id: "p" } } } }],
      included: [{ type: "preReleaseVersions", id: "p", attributes: { version: "1.0.2" } }],
    };
    expect(joinNewest(builds)).toEqual({ number: "14", version: "1.0.2", uploadedDate: "u", processingState: "VALID", expired: false });
    expect(joinNewest({ data: [] })).toBeUndefined();
  });

  it("shows the Store and the APK from the ledger, noting newer built artifacts not yet submitted or published", () => {
    const ledger = [
      { channel: "windows-store", step: "package", version: "1.0.3", commit: OLD, at: "2026-12-07T10:00:00Z" },
      { channel: "windows-store", step: "submitted", version: "1.0.3", commit: NEW, at: "2026-12-07T11:00:00Z" },
      { channel: "android-binary", runtime: "a3", versionCode: "6", version: "1.0.5", commit: NEW, at: "2026-12-09T13:27:00Z" },
    ];
    expect(ledgerRows(ledger)).toEqual([
      { channel: "Windows Store", version: "1.0.3", commit: NEW, date: "2026-12-07T11:00:00Z", note: "submitted in Partner Center" },
      { channel: "Android APK", note: "nothing in the ledger, APK 1.0.5 (versionCode 6, 111111111) built, not marked published" },
    ]);
    const next = [...ledger, { channel: "windows-store", step: "package", version: "1.0.4", commit: OLD, at: "2026-12-08T10:00:00Z" }];
    expect(ledgerRows(next)[0].note).toBe("submitted in Partner Center, package 1.0.4 (222222222) built, not marked submitted");
  });

  it("writes dates in Berlin's time and a table with each commit's distance", () => {
    expect(berlin("2026-12-07T12:18:12Z")).toBe("2026-12-07 13:18");
    expect(berlin("2026-07-01T12:00:00Z")).toBe("2026-07-01 14:00");
    const table = render(
      [{ channel: "a", version: "1.0.3", commit: NEW, date: "2026-12-07T12:18:12Z", note: "n" }, { channel: "bb", commit: OLD }, { channel: "c", note: "none" }],
      (commit) => (commit === NEW ? { behind: 3, ahead: 1 } : undefined),
    );
    expect(table.split("\n")).toEqual([
      "channel  version  commit     date (Berlin)     behind       note",
      "a        1.0.3    111111111  2026-12-07 13:18  3 +1         n",
      "bb                222222222                    not in repo",
      "c                                                           none",
    ]);
  });
});

describe("status", () => {
  it("lists production channels, TestFlight and OTA runtimes with an alignment header, and sends nothing", async () => {
    const records = join(root, "builds");
    mkdirSync(records);
    writeFileSync(join(records, "runtime-6.json"), JSON.stringify({ fingerprints: { ios: "f" }, frozen: { ios: true } }));
    writeFileSync(join(records, "runtime-6.json.bak-a1a"), "not a record");
    writeFileSync(join(records, "runtime-a2.json"), JSON.stringify({ fingerprints: { android: "f" } }));
    appendEntry(records, { channel: "windows-store", step: "package", version: "1.0.3", commit: NEW, file: "Studium-Autopilot-1.0.3-1111111111.appx", sha256: SHA });
    const asked = [];
    const git = (...args) => {
      if (args[0] === "rev-parse") return NEW;
      if (args[0] === "show") return 'const RUNTIME_VERSION = "7";\n  version: "1.0.3",\n  android: {\n    runtimeVersion: "a2",\n';
      if (args[0] === "cat-file") return args[2] === `${OLD}^{commit}` ? undefined : "";
      return "0";
    };
    const out = await status({
      recordsDir: records,
      target: "origin/main",
      git,
      fetchManifest: async (platform, runtime) => {
        asked.push(`${platform} ${runtime}`);
        return runtime === "6" ? { manifest: manifest("abcdef12-x", "2026-12-07T12:00:00Z", "1.0.2", OLD) } : { none: true };
      },
      fetchAsc: async () => ({ error: "no key" }),
    });
    expect(asked.sort()).toEqual(["android a2", "ios 6", "ios 7"]);
    const lines = out.split("\n");
    expect(lines[0]).toBe("against origin/main = 111111111: version 1.0.3, iOS runtime 7, Android runtime a2");
    expect(lines[1]).toBe("alignment: diverged — App Store unknown, Windows Store none, Android APK none");
    expect(lines.slice(4).map((line) => line.split(/\s{2,}/)[0])).toEqual([
      "App Store and TestFlight",
      "Windows Store",
      "Android APK",
      "iOS OTA, runtime 7",
      "iOS OTA, runtime 6",
      "Android OTA, runtime a2",
    ]);
    expect(out).toMatch(/iOS OTA, runtime 6 +1\.0\.2 +222222222 .* not in repo +frozen, update abcdef12/);
    expect(out).toMatch(/Windows Store +no submission in the ledger, package 1\.0\.3 \(111111111\) built, not marked submitted/);
  });

  it("asks oracle up to runtime 3, Pages after, as the platform's device", async () => {
    expect(manifestUrl("3")).toBe("https://studium.tail32828b.ts.net/updates/runtime-3/manifest.json");
    expect(manifestUrl("4")).toBe("https://updates.studium-autopilot.de/runtime-4/manifest.json");
    expect(manifestUrl("a1")).toBe("https://updates.studium-autopilot.de/runtime-a1/manifest.json");
    const seen = [];
    const fetcher = async (url, init) => {
      seen.push([url, init.headers["expo-platform"], init.headers["user-agent"]]);
      return url.includes("a2") ? new Response("", { status: 404 }) : new Response(JSON.stringify({ id: "x" }), { status: 200 });
    };
    expect(await fetchManifest("android", "a2", fetcher)).toEqual({ none: true });
    expect(await fetchManifest("ios", "6", fetcher)).toEqual({ manifest: { id: "x" } });
    expect(seen.map(([, platform, agent]) => [platform, agent])).toEqual([["android", "okhttp/4.9.2"], ["ios", expect.stringContaining("CFNetwork")]]);
    expect(await fetchManifest("ios", "6", async () => new Response("", { status: 503 }))).toEqual({ error: expect.stringContaining("HTTP 503") });
  });
});
