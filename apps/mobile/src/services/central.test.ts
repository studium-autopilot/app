import { describe, expect, it } from "vitest";
import {
  CENTRAL_FILE_NAMES,
  CENTRAL_READER_VERSION,
  groupDepartmentsOf,
  type CentralFetchResult,
  type SourceGroup,
} from "@studium-autopilot/core";
import { loadDeviceValue, saveDeviceValue } from "../data/deviceRepo";
import { migrate } from "../data/migrations";
import { loadReference } from "../data/referenceRepo";
import { openNodeDb } from "../data/testing/nodeDb";
import { applyCentral, centralStatus, forgetOtherReader } from "./central";
import { demoCentralSource } from "./demoCentral";

const NOW = Date.UTC(2026, 10, 9, 9, 0);

async function freshDb() {
  const db = openNodeDb();
  await migrate(db);
  return db;
}

describe("central data", () => {
  it("stores every file of the snapshot with its checksum, then finds nothing new", async () => {
    const db = await freshDb();
    const result = await demoCentralSource({});
    const applied = await applyCentral(db, result, NOW);
    expect(applied.failed).toEqual([]);
    expect(applied.updated).toEqual(CENTRAL_FILE_NAMES);
    const reference = await loadReference(db);
    expect(reference.events.central.length).toBeGreaterThan(100);
    expect(reference.timetables.central.sessions.length).toBeGreaterThan(100);
    expect(reference.examPeriods.length).toBeGreaterThan(0);
    expect(reference.chapterLists.length).toBeGreaterThan(0);
    // The talks of angebote.json sit in their own layer; they reach the study view for students who follow their group.
    expect(reference.events.offers).toHaveLength(28);
    expect(reference.sourceGroups).toHaveLength(23);
    expect(reference.literature.map((list) => list.moduleCode)).toEqual(["B110", "B180", "E101", "S100", "S110"]);
    const again = await demoCentralSource(reference.checksums);
    expect(again.kind === "ok" && CENTRAL_FILE_NAMES.every((name) => again.files[name].status === "unchanged")).toBe(
      true,
    );
    expect(
      centralStatus(again, await applyCentral(db, again, NOW), { state: "stale", checkedAt: null, notice: null }, NOW)
        .state,
    ).toBe("current");
  });

  it("carries the manifest's notice: kept while the manifest can't be read, gone when the manifest drops it", async () => {
    const db = await freshDb();
    const good = await demoCentralSource({});
    if (good.kind !== "ok") throw new Error(good.kind);
    const none = { updated: [], failed: [] };
    const noticed = centralStatus(
      { ...good, manifest: { ...good.manifest, notice: "ILIAS sieht anders aus." } },
      await applyCentral(db, good, NOW),
      { state: "stale", checkedAt: null, notice: null },
      NOW,
    );
    expect(noticed).toEqual({ state: "current", checkedAt: NOW, notice: "ILIAS sieht anders aus." });
    const offline = centralStatus({ kind: "failed", error: { kind: "offline" } }, none, noticed, NOW + 1);
    expect(offline).toEqual({ state: "stale", checkedAt: NOW, notice: "ILIAS sieht anders aus." });
    expect(
      centralStatus({ kind: "paused", manifest: { files: {}, paused: true, notice: "Pause" } }, none, offline, NOW + 2),
    ).toEqual({ state: "paused", checkedAt: NOW + 2, notice: "Pause" });
    expect(centralStatus(good, none, noticed, NOW + 3).notice).toBeNull();
  });

  it("reads every file again after the reader changed, keeping the old data until then", async () => {
    const db = await freshDb();
    await applyCentral(db, await demoCentralSource({}), NOW);
    await db.run("INSERT INTO central_file (name, sha256, applied_at, data) VALUES ('unterlagen.json', ?, 0, '[]')", [
      "a".repeat(64),
    ]);
    expect(await forgetOtherReader(db, CENTRAL_READER_VERSION)).toBe(false);
    const before = await loadReference(db);

    expect(await forgetOtherReader(db, 0)).toBe(true);
    const forgotten = await loadReference(db);
    expect(Object.keys(forgotten.checksums).sort()).toEqual([...CENTRAL_FILE_NAMES].sort());
    expect(Object.values(forgotten.checksums).every((sha) => sha === "")).toBe(true);
    expect(forgotten.chapterLists).toEqual(before.chapterLists);
    expect(forgotten.events.central).toEqual(before.events.central);

    const again = await demoCentralSource(forgotten.checksums);
    expect(again.kind === "ok" && CENTRAL_FILE_NAMES.every((name) => again.files[name].status === "updated")).toBe(
      true,
    );
  });

  it("treats a whole file stored by a build before the reader version as empty (the iPad's start failed on it, 10.11.)", async () => {
    const db = await freshDb();
    for (const name of ["semester.json", "kapitel.json", "literatur.json"]) {
      const data = JSON.stringify({ schema: 1, stand: "2026-11-01", module: {} });
      await db.run("INSERT INTO central_file (name, sha256, applied_at, data) VALUES (?, ?, 0, ?)", [
        name,
        "a".repeat(64),
        data,
      ]);
    }
    const reference = await loadReference(db);
    expect([reference.examPeriods, reference.chapterLists, reference.literature]).toEqual([[], [], []]);
  });

  it("keeps a file's last state when it fails, its reader rejects it or the manifest no longer lists it", async () => {
    const db = await freshDb();
    const good = await demoCentralSource({});
    await applyCentral(db, good, NOW);
    const before = await loadReference(db);
    if (good.kind !== "ok") throw new Error(good.kind);
    const next: CentralFetchResult = {
      ...good,
      files: {
        ...good.files,
        "termine.json": { status: "failed", error: { kind: "checksum" } },
        "kapitel.json": { status: "updated", sha256: "f".repeat(64), json: { schema: 2 } },
        "semester.json": { status: "absent" },
      },
    };
    const applied = await applyCentral(db, next, NOW);
    expect(applied.failed.sort()).toEqual(["kapitel.json", "termine.json"]);
    const after = await loadReference(db);
    expect(after.events.central).toEqual(before.events.central);
    expect(after.chapterLists).toEqual(before.chapterLists);
    expect(after.checksums["kapitel.json"]).toBe(before.checksums["kapitel.json"]);
    expect(after.examPeriods).toEqual(before.examPeriods);
    expect(centralStatus(next, applied, { state: "current", checkedAt: 1, notice: null }, NOW).state).toBe("stale");
  });

  it("normalizes pre-21 cached sourceGroups on read without mutating SQLite, and preserves reader-21 university-wide groups", async () => {
    const db = await freshDb();
    const cached: readonly SourceGroup[] = [
      { id: "fachbereich", name: "Fachbereich WiWi", kind: "department", channels: [] },
      { id: "pruefungsamt", name: "Prüfungsamt", kind: "university", channels: [] },
      { id: "universitaet", name: "Universität", kind: "university", channels: [] },
      { id: "fachbereich-informatik", name: "Informatik", kind: "department", department: "informatik", channels: [] },
    ];
    const rawJson = JSON.stringify(cached);
    await db.run("INSERT INTO central_file (name, sha256, applied_at, data) VALUES ('quellen.json', ?, 0, ?)", [
      "a".repeat(64),
      rawJson,
    ]);

    // Pre-21 reader cache (reader 20): legacy DEPARTMENT_GROUPS normalize to "wiwi" at read time.
    await saveDeviceValue(db, "centralReader", 20);
    const legacy = await loadReference(db);
    expect(legacy.sourceGroups.map((g) => [g.id, g.department])).toEqual([
      ["fachbereich", "wiwi"],
      ["pruefungsamt", "wiwi"],
      ["universitaet", undefined],
      ["fachbereich-informatik", "informatik"],
    ]);
    expect(groupDepartmentsOf(legacy.sourceGroups).get("pruefungsamt")).toBe("wiwi");
    // Read-only: SQLite still holds the untouched cached JSON.
    const stored = await db.get<{ data: string }>("SELECT data FROM central_file WHERE name = 'quellen.json'");
    expect(stored?.data).toBe(rawJson);

    // Reader 21+: missing department means explicit fachbereich: "alle" (university-wide) and must stay undefined.
    await saveDeviceValue(db, "centralReader", CENTRAL_READER_VERSION);
    const current = await loadReference(db);
    expect(current.sourceGroups.map((g) => [g.id, g.department])).toEqual([
      ["fachbereich", undefined],
      ["pruefungsamt", undefined],
      ["universitaet", undefined],
      ["fachbereich-informatik", "informatik"],
    ]);
    expect(groupDepartmentsOf(current.sourceGroups).get("pruefungsamt")).toBeNull();
  });

  it("recognizes reader-21 quellen.json immediately on restart even before centralReader updates to 21", async () => {
    const db = await freshDb();
    // Simulate a pre-21 cache that never wrote sourceGroupsReader.
    const legacyGroups: readonly SourceGroup[] = [
      { id: "pruefungsamt", name: "Prüfungsamt", kind: "university", channels: [] },
    ];
    await db.run("INSERT INTO central_file (name, sha256, applied_at, data) VALUES ('quellen.json', ?, 0, ?)", [
      "a".repeat(64),
      JSON.stringify(legacyGroups),
    ]);
    await saveDeviceValue(db, "centralReader", 20);
    expect(groupDepartmentsOf((await loadReference(db)).sourceGroups).get("pruefungsamt")).toBe("wiwi");

    // Apply a reader-21 quellen.json with explicit fachbereich: "alle", without updating centralReader yet (crash window).
    const base = await demoCentralSource({});
    if (base.kind !== "ok") throw new Error(base.kind);
    const unchanged = { status: "unchanged" as const, sha256: "a".repeat(64) };
    const quellenOnly: CentralFetchResult = {
      ...base,
      files: {
        "termine.json": unchanged,
        "semester.json": unchanged,
        "veranstaltungen.json": unchanged,
        "kapitel.json": unchanged,
        "angebote.json": unchanged,
        "literatur.json": unchanged,
        "quellen.json": {
          status: "updated",
          sha256: "b".repeat(64),
          json: {
            schema: 1,
            stand: "2026-11-09",
            gruppen: [
              { id: "pruefungsamt", name: "Prüfungsamt", art: "uni", fachbereich: "alle", kanaele: [] },
              { id: "fachbereich", name: "Fachbereich WiWi", art: "fachbereich", fachbereich: "wiwi", kanaele: [] },
            ],
          },
        },
      },
    };
    const applied = await applyCentral(db, quellenOnly, NOW);
    expect(applied).toEqual({ updated: ["quellen.json"], failed: [] });
    expect(await loadDeviceValue(db, "centralReader", 0)).toBe(20);
    expect(await loadDeviceValue(db, "sourceGroupsReader", 0)).toBe(CENTRAL_READER_VERSION);

    // centralReader is still 20, yet loadReference() must preserve department: undefined (null in groupDepartmentsOf).
    const afterCrash = await loadReference(db);
    expect(afterCrash.sourceGroups.map((g) => [g.id, g.department])).toEqual([
      ["pruefungsamt", undefined],
      ["fachbereich", "wiwi"],
    ]);
    expect(groupDepartmentsOf(afterCrash.sourceGroups).get("pruefungsamt")).toBeNull();
    expect(groupDepartmentsOf(afterCrash.sourceGroups).get("fachbereich")).toBe("wiwi");
  });
});
