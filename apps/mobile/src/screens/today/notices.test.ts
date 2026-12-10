import { describe, expect, it } from "vitest";
import type { SessionChangeGroup } from "@studium-autopilot/core";
import { noticeRows } from "./notices";

/** Monday 16 November 2026. */
const TODAY = "2026-11-16";
const slot = { startMinute: 600, endMinute: 720, room: "Hörsaal 9", cancelled: false };
const cancelled: SessionChangeGroup = {
  first: {
    id: "x|2026-11-17",
    seriesId: "alma:b180",
    moduleCode: "B180",
    courseKind: "lecture",
    at: 0,
    told: false,
    kind: "cancelled",
    date: "2026-11-17",
    before: slot,
    after: { ...slot, cancelled: true },
  },
  dates: ["2026-11-17"],
  ids: ["x|2026-11-17"],
};
const rows = (groups: readonly SessionChangeGroup[], ilias: number, newDocuments: number, always: boolean) =>
  noticeRows({ groups, ilias, newDocuments, today: TODAY, always });

describe("Heute's notices under the lists (iPhone, iPad portrait)", () => {
  it("show a notice only while it counts something", () => {
    expect(rows([cancelled], 2, 7, false).map((row) => [row.kind, row.title, row.meta])).toEqual([
      ["changes", "3 Änderungen", "B180 Vorlesung fällt morgen aus · 2 in ILIAS"],
      ["documents", "7 neue Unterlagen", undefined],
    ]);
    expect(rows([], 2, 0, false).map((row) => row.title)).toEqual(["2 Änderungen"]);
    expect(rows([], 0, 1, false).map((row) => row.title)).toEqual(["1 neue Unterlage"]);
    expect(rows([], 0, 0, false)).toEqual([]);
  });

  it("lead in warn only while a session changed", () => {
    expect(rows([cancelled], 0, 0, false)[0]?.timetable).toBe(true);
    expect(rows([], 2, 0, false)[0]?.timetable).toBe(false);
  });
});

describe("Heute's notices beside the week (iPad landscape): both rows always, so the lists' card keeps its height", () => {
  it("shows a zero count as a muted row in the pages' own words (\"Keine Änderungen.\", \"Keine neuen Unterlagen.\")", () => {
    expect(rows([], 0, 0, true)).toEqual([
      { kind: "changes", title: "Keine Änderungen", meta: "Stundenplan und ILIAS", none: true, timetable: false, label: "Keine Änderungen im Stundenplan und in ILIAS" },
      { kind: "documents", title: "Keine neuen Unterlagen", none: true, timetable: false },
    ]);
    // One notice: the other row muted beside it.
    expect(rows([], 2, 0, true).map((row) => [row.title, row.none])).toEqual([
      ["2 Änderungen", false],
      ["Keine neuen Unterlagen", true],
    ]);
    expect(rows([], 0, 7, true).map((row) => [row.title, row.none])).toEqual([
      ["Keine Änderungen", true],
      ["7 neue Unterlagen", false],
    ]);
  });

  it("gives every row the same lines with two, one or no notices: the changes' row a meta line, the documents' none", () => {
    const shape = (list: ReturnType<typeof rows>) => list.map((row) => [row.kind, Boolean(row.meta)]);
    const two = shape(rows([cancelled], 2, 7, true));
    expect(two).toEqual([
      ["changes", true],
      ["documents", false],
    ]);
    for (const [groups, ilias, docs] of [
      [[], 2, 0],
      [[cancelled], 0, 0],
      [[], 0, 7],
      [[], 0, 0],
    ] as const) {
      expect(shape(rows(groups, ilias, docs, true)), `${groups.length}/${ilias}/${docs}`).toEqual(two);
    }
  });
});
