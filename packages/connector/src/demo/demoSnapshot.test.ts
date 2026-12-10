import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { addDays, parseAgentSnapshot } from "@studium-autopilot/core";
import { demoSnapshotAt, MONDAY_MS } from "../testing";

const MAX_PLAINTEXT_BYTES = 150 * 1024;

describe("demo agent snapshot", () => {
  it("builds from the demo world, small enough to upload, and reads back", async () => {
    const snapshot = await demoSnapshotAt(MONDAY_MS);
    const json = JSON.stringify(snapshot);
    const plain = new TextEncoder().encode(json).length;
    const gzip = gzipSync(json).length;
    console.log(`demo snapshot: ${plain} bytes plaintext, ${gzip} bytes gzip; ${snapshot.lessons.length} lessons, ${snapshot.dates.length} dates, ${snapshot.modules.length} modules`);
    expect(plain).toBeLessThanOrEqual(MAX_PLAINTEXT_BYTES);
    expect(parseAgentSnapshot(JSON.parse(json))).toEqual({ kind: "ok", snapshot: JSON.parse(json) });
  });

  it("has the demo week's cancelled B180 lecture and the moved E230 lecture, as lessons and as changes", async () => {
    const snapshot = await demoSnapshotAt(MONDAY_MS);
    // Alma cancels B180 on Tuesday; the central data itself lists Wednesday's central E230 lecture as cancelled, as Heute shows.
    expect(snapshot.lessons.filter((l) => l.status === "cancelled" && l.cancelledBy === "source").map((l) => `${l.date} ${l.module} ${l.source}`)).toEqual([
      "2026-11-17 B180 alma",
      "2026-11-18 E230 central",
    ]);
    expect(snapshot.lessons.find((l) => l.status === "changed")).toMatchObject({ date: "2026-11-18", module: "E230", room: "Kupferbau, Hörsaal 25" });
    expect(snapshot.changes.map((c) => `${c.kind} ${c.date} ${c.module}`)).toEqual(["cancelled 2026-11-17 B180", "moved 2026-11-18 E230"]);
  });

  it("has the ILIAS deadlines in 2, 5 and 12 days with their modules, and the own exam in three weeks", async () => {
    const snapshot = await demoSnapshotAt(MONDAY_MS);
    const ilias = snapshot.dates.filter((d) => d.source === "ilias" && d.kind === "deadline" && d.date >= "2026-11-16");
    expect(ilias.map((d) => `${d.date} ${d.module} ${d.title}`)).toEqual([
      "2026-11-18 S100 Abgabe Übungsblatt 4",
      "2026-11-21 B180 Hausaufgabe 2: Buchungssätze",
      "2026-11-25 S100 Abgabe Übungsblatt 4",
      "2026-11-28 S220 Problem Set 3",
    ]);
    expect(snapshot.dates.find((d) => d.kind === "exam" && d.module === "B290")).toMatchObject({ date: addDays("2026-11-16", 21), source: "own" });
  });
});
