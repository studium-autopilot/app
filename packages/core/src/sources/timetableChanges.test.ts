import { describe, expect, it } from "vitest";
import type { CourseSeries, Session } from "../events/types";
import type { Timetable } from "../study/timetable/sessions";
import { changeGroups, mergeChanges, shownChanges, timetableChanges } from "./timetableChanges";

const TODAY = "2026-11-16";
const clock = { today: TODAY, now: Date.UTC(2026, 10, 16, 6, 0) };
const lecture: CourseSeries = {
  id: "alma:b180",
  source: "alma",
  moduleCode: "B180",
  kind: "lecture",
  title: "B180",
  semester: "WS 2026/27",
};
const DATES = ["2026-11-10", "2026-11-17", "2026-11-24", "2026-12-01", "2026-12-08"];
const session = (date: string, fields: Partial<Session> = {}): Session => ({
  seriesId: lecture.id,
  date,
  startMinute: 600,
  endMinute: 720,
  room: "Hörsaal 9",
  online: false,
  status: "normal",
  ...fields,
});
const tt = (sessions: Session[]): Timetable => ({ series: [lecture], sessions });
const changesOf = (before: Timetable, after: Timetable) => {
  const diff = timetableChanges(before, after, clock);
  if (diff.kind !== "compared") throw new Error(diff.kind);
  return diff.changes;
};

describe("timetableChanges", () => {
  const base = tt(DATES.map((d) => session(d)));

  it("treats first read as baseline and detects cancelled, reinstated, moved, and added sessions while ignoring past/c.t. noise", () => {
    expect(timetableChanges(tt([]), base, clock)).toEqual({ kind: "baseline" });
    const cancelled = tt(
      base.sessions.map((s) => (s.date === "2026-11-17" ? { ...s, status: "cancelled", cancelledBy: "source" } : s)),
    );
    expect(changesOf(base, cancelled)).toMatchObject([{ kind: "cancelled", date: "2026-11-17" }]);
    expect(changesOf(cancelled, base)).toMatchObject([{ kind: "reinstated", date: "2026-11-17" }]);
    const moved = tt(
      base.sessions.map((s) => (s.date === "2026-11-24" ? { ...s, startMinute: 840, room: "Hörsaal 21" } : s)),
    );
    expect(changesOf(base, moved)).toMatchObject([{ kind: "moved", room: true, time: true, date: "2026-11-24" }]);
    const extra = tt([
      ...base.sessions,
      session("2026-11-19", { status: "extra" }),
      session("2026-12-03", { status: "extra" }),
    ]);
    expect(changesOf(base, extra).map((c) => [c.kind, c.date])).toEqual([["added", "2026-11-19"]]);
    expect(changesOf(base, tt(base.sessions.map((s) => ({ ...s, startMinute: 615, endMinute: 705 }))))).toEqual([]);
    expect(
      changesOf(base, tt(base.sessions.map((s) => (s.date === "2026-11-10" ? { ...s, status: "cancelled" } : s)))),
    ).toEqual([]);
  });

  it("reads Alma EXDATE + single event as a move and ignores swapping between group appointments", () => {
    const before = tt(DATES.map((d) => session(d, { appointment: "weekly" })));
    const moved = tt([
      ...before.sessions.filter((s) => s.date !== "2026-12-08"),
      session("2026-12-08", { appointment: "single", status: "changed", room: "Hörsaal 21" }),
    ]);
    expect(changesOf(before, moved)).toMatchObject([{ kind: "moved", date: "2026-12-08", room: true, time: false }]);
    const swapped = tt(DATES.map((d) => session(d, { appointment: "group 5", startMinute: 840, endMinute: 960 })));
    expect(changesOf(before, swapped)).toEqual([]);
  });

  it("merges, filters, and groups open changes", () => {
    const cancelled = tt(base.sessions.map((s) => (s.date === "2026-11-17" ? { ...s, status: "cancelled" } : s)));
    const first = changesOf(base, cancelled);
    expect(mergeChanges(first, changesOf(cancelled, base), TODAY)).toEqual([]);
    const told = first.map((c) => ({ ...c, told: true }));
    expect(mergeChanges(told, changesOf(cancelled, base), TODAY)).toMatchObject([{ kind: "reinstated", told: false }]);
    expect(shownChanges(first, { ...cancelled, hiddenSeries: new Set([lecture.id]) })).toEqual([]);
    const multi = changesOf(base, tt(base.sessions.map((s) => (s.date > TODAY ? { ...s, room: "Hörsaal 21" } : s))));
    expect(changeGroups(multi).map((g) => [g.first.kind, g.dates.length])).toEqual([["moved", 4]]);
  });
});
