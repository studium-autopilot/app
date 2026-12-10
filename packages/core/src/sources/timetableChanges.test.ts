import { describe, expect, it } from "vitest";
import type { CourseSeries, Session } from "../events/types";
import type { Timetable } from "../study/timetable/sessions";
import { addDays } from "../time/isoDate";
import { changeGroups, mergeChanges, shownChanges, timetableChanges, type SessionChange } from "./timetableChanges";

/** Monday 16 November 2026. */
const TODAY = "2026-11-16";
const NOW = Date.UTC(2026, 10, 16, 6, 0);
const clock = { today: TODAY, now: NOW };

const lecture: CourseSeries = { id: "alma:b180", source: "alma", moduleCode: "B180", kind: "lecture", title: "B180 Beispielkurs", semester: "WS 2026/27" };
const exercise: CourseSeries = { id: "alma:s100u", source: "alma", moduleCode: "S100", kind: "exercise", title: "S100 Übung", semester: "WS 2026/27" };

function session(seriesId: string, date: string, fields: Partial<Session> = {}): Session {
  return { seriesId, date, startMinute: 600, endMinute: 720, room: "Hörsaal 9", online: false, status: "normal", ...fields };
}

const weekly = (seriesId: string, dates: readonly string[]) => dates.map((date) => session(seriesId, date));
const DATES = ["2026-11-10", "2026-11-17", "2026-11-24", "2026-12-01", "2026-12-08"];

function timetable(sessions: Session[], series: CourseSeries[] = [lecture, exercise]): Timetable {
  return { series, sessions };
}

/** The B180 lecture as stored, then with `edit` applied to the session on `date`. */
function edited(date: string, edit: Partial<Session>): [Timetable, Timetable] {
  const before = timetable(weekly(lecture.id, DATES));
  const after = timetable(before.sessions.map((s) => (s.date === date ? { ...s, ...edit } : s)));
  return [before, after];
}

const changesOf = (before: Timetable, after: Timetable) => {
  const diff = timetableChanges(before, after, clock);
  if (diff.kind !== "compared") throw new Error(diff.kind);
  return diff.changes;
};

describe("timetableChanges", () => {
  it("reports nothing on the first read: the baseline", () => {
    expect(timetableChanges(timetable([]), timetable(weekly(lecture.id, DATES)), clock)).toEqual({ kind: "baseline" });
  });

  it("finds a cancelled session with its module, kind and both slots", () => {
    const [before, after] = edited("2026-11-17", { status: "cancelled", cancelledBy: "source" });
    expect(changesOf(before, after)).toEqual([
      {
        id: "alma:b180|2026-11-17|600",
        kind: "cancelled",
        seriesId: lecture.id,
        date: "2026-11-17",
        moduleCode: "B180",
        courseKind: "lecture",
        at: NOW,
        told: false,
        before: { startMinute: 600, endMinute: 720, room: "Hörsaal 9", cancelled: false },
        after: { startMinute: 600, endMinute: 720, room: "Hörsaal 9", cancelled: true },
      },
    ]);
  });

  it("counts a free day the source added as cancelled too", () => {
    const [before, after] = edited("2026-11-24", { status: "cancelled", cancelledBy: "break" });
    expect(changesOf(before, after).map((c) => [c.kind, c.date])).toEqual([["cancelled", "2026-11-24"]]);
  });

  it("finds a session that takes place again after all", () => {
    const [held, cancelled] = edited("2026-11-17", { status: "cancelled", cancelledBy: "source" });
    expect(changesOf(cancelled, held).map((c) => c.kind)).toEqual(["reinstated"]);
  });

  it("finds another room and another time, and says which", () => {
    const [before, room] = edited("2026-11-17", { room: "Hörsaal 21", status: "changed" });
    expect(changesOf(before, room)).toMatchObject([{ kind: "moved", room: true, time: false, after: { room: "Hörsaal 21" } }]);
    const [, time] = edited("2026-11-24", { startMinute: 840, endMinute: 960 });
    expect(changesOf(before, time)).toMatchObject([{ kind: "moved", room: false, time: true, date: "2026-11-24", id: "alma:b180|2026-11-24|600" }]);
    const [, both] = edited("2026-11-24", { startMinute: 615, room: "Hörsaal 21" });
    expect(changesOf(before, both)).toMatchObject([{ kind: "moved", room: true, time: true }]);
  });

  it("takes a room announced or dropped, or written another way, for no move", () => {
    const before = timetable(weekly(lecture.id, DATES).map((s) => (s.date === "2026-11-17" ? { ...s, room: undefined } : s)));
    const announced = timetable(weekly(lecture.id, DATES));
    expect(changesOf(before, announced)).toEqual([]);
    expect(changesOf(announced, before)).toEqual([]);
    const [, spelled] = edited("2026-11-17", { room: "Hörsaal  9," });
    expect(changesOf(announced, spelled)).toEqual([]);
  });

  it("leaves out past days, a course booked or dropped, and an appointment ending earlier", () => {
    const [before, past] = edited("2026-11-10", { status: "cancelled" });
    expect(changesOf(before, past)).toEqual([]);
    const booked = timetable([...before.sessions, ...weekly(exercise.id, DATES)]);
    expect(changesOf(before, booked)).toEqual([]);
    expect(changesOf(booked, before)).toEqual([]);
    const shorter = timetable(before.sessions.filter((s) => s.date < "2026-12-01"));
    expect(changesOf(before, shorter)).toEqual([]);
  });

  it("takes a date gone from an appointment that goes on for cancelled, and a date moved to another day for that and a new one", () => {
    const before = timetable(weekly(lecture.id, DATES).map((s) => ({ ...s, appointment: "a" })));
    const moved = timetable([
      ...before.sessions.filter((s) => s.date !== "2026-11-24"),
      session(lecture.id, "2026-11-26", { appointment: "a", status: "changed", startMinute: 840, endMinute: 960 }),
    ]);
    expect(changesOf(before, moved)).toMatchObject([
      { kind: "cancelled", date: "2026-11-24", after: { cancelled: true, gone: true } },
      { kind: "added", date: "2026-11-26", after: { startMinute: 840 } },
    ]);
    // Beyond two weeks the new day is told too: it belongs to the date taken out.
    const later = timetable([
      ...before.sessions.filter((s) => s.date !== "2026-12-08"),
      session(lecture.id, "2026-12-10", { appointment: "a", status: "changed" }),
      session(lecture.id, "2026-12-15", { appointment: "a" }),
    ]);
    expect(changesOf(before, later).map((c) => [c.kind, c.date])).toEqual([
      ["cancelled", "2026-12-08"],
      ["added", "2026-12-10"],
    ]);
  });

  it("reads Alma's move as an EXDATE plus a single event that day as one session moved", () => {
    const weekly = (sessions: Session[]) => sessions.map((s) => ({ ...s, appointment: "weekly" }));
    const before = timetable(weekly(DATES.map((date) => session(lecture.id, date))));
    const single = (fields: Partial<Session>) =>
      timetable([...before.sessions.filter((s) => s.date !== "2026-12-08"), session(lecture.id, "2026-12-08", { appointment: "single", status: "changed", ...fields })]);
    expect(changesOf(before, single({ room: "Hörsaal 21" }))).toMatchObject([{ kind: "moved", date: "2026-12-08", room: true, time: false }]);
    expect(changesOf(before, single({ startMinute: 840, endMinute: 960 }))).toMatchObject([{ kind: "moved", date: "2026-12-08", room: false, time: true }]);
  });

  it("reads another group of a course with one title (another appointment) as no change", () => {
    const before = timetable(weekly(exercise.id, DATES).map((s) => ({ ...s, appointment: "group 3" })));
    const swapped = timetable(weekly(exercise.id, DATES).map((s) => ({ ...s, appointment: "group 5", startMinute: 840, endMinute: 960 })));
    expect(changesOf(before, swapped)).toEqual([]);
    const otherDay = timetable(weekly(exercise.id, DATES).map((s) => ({ ...s, appointment: "group 5", date: addDays(s.date, 2) })));
    expect(changesOf(before, otherDay)).toEqual([]);
    // Even if Alma kept the old group's past dates.
    const keptPast = timetable([...before.sessions.filter((s) => s.date < TODAY), ...swapped.sessions.filter((s) => s.date >= TODAY)]);
    expect(changesOf(before, keptPast)).toEqual([]);
  });

  it("finds a single date added as an appointment of its own while the course goes on", () => {
    const before = timetable(weekly(lecture.id, DATES).map((s) => ({ ...s, appointment: "weekly" })));
    const extra = timetable([...before.sessions, session(lecture.id, "2026-11-20", { appointment: "single", status: "extra" })]);
    expect(changesOf(before, extra)).toMatchObject([{ kind: "added", date: "2026-11-20" }]);
  });

  it("compares a read without appointments (an older reader's) with one that has them as nothing", () => {
    const before = timetable(weekly(lecture.id, DATES));
    const after = timetable(before.sessions.map((s) => ({ ...s, appointment: "a", ...(s.date === "2026-11-17" ? { status: "cancelled" as const } : {}) })));
    expect(changesOf(before, after)).toEqual([]);
  });

  it("takes nominal hours written c.t., or back, for the same time", () => {
    const before = timetable(weekly(lecture.id, DATES));
    const ct = timetable(before.sessions.map((s) => ({ ...s, startMinute: 615, endMinute: 705 })));
    expect(changesOf(before, ct)).toEqual([]);
    expect(changesOf(ct, before)).toEqual([]);
  });

  it("finds a date added to a known course within two weeks, never further out", () => {
    const before = timetable(weekly(lecture.id, DATES));
    const extra = session(lecture.id, "2026-11-19", { startMinute: 840, endMinute: 960, status: "extra" });
    const later = session(lecture.id, "2026-12-03", { status: "extra" });
    const cancelledExtra = session(lecture.id, "2026-11-20", { status: "cancelled" });
    const after = timetable([...before.sessions, extra, later, cancelledExtra]);
    expect(changesOf(before, after)).toMatchObject([{ kind: "added", before: null, date: "2026-11-19", after: { startMinute: 840 } }]);
  });

  it("pairs two sessions of one day by their start, then in time order", () => {
    const morning = session(lecture.id, "2026-11-18", { startMinute: 480, endMinute: 600 });
    const afternoon = session(lecture.id, "2026-11-18", { startMinute: 840, endMinute: 960 });
    const before = timetable([morning, afternoon]);
    const after = timetable([morning, { ...afternoon, startMinute: 870, endMinute: 990 }]);
    expect(changesOf(before, after)).toMatchObject([{ kind: "moved", time: true, before: { startMinute: 840 }, after: { startMinute: 870 } }]);
  });
});

describe("mergeChanges", () => {
  const [stored, cancelled] = edited("2026-11-17", { status: "cancelled" });
  const first = changesOf(stored, cancelled);

  it("keeps what the student saw before a second edit, and drops an edit undone before they looked", () => {
    const moved = timetable(stored.sessions.map((s) => (s.date === "2026-11-17" ? { ...s, room: "Hörsaal 21" } : s)));
    const open = mergeChanges([], first, TODAY);
    const second = mergeChanges(open, changesOf(cancelled, moved), TODAY);
    expect(second).toMatchObject([{ id: first[0]?.id, kind: "moved", room: true, before: { room: "Hörsaal 9", cancelled: false }, after: { room: "Hörsaal 21" } }]);
    expect(mergeChanges(open, changesOf(cancelled, stored), TODAY)).toEqual([]);
  });

  it("reads a session's next change against what a notification told", () => {
    const told = mergeChanges([], first, TODAY).map((c) => ({ ...c, told: true }));
    expect(mergeChanges(told, changesOf(cancelled, stored), TODAY)).toMatchObject([{ id: first[0]?.id, kind: "reinstated", told: false }]);
  });

  it("closes a cancellation of a date gone when the date comes back", () => {
    const before = timetable(weekly(lecture.id, DATES).map((s) => ({ ...s, appointment: "a" })));
    const without = timetable(before.sessions.filter((s) => s.date !== "2026-11-24"));
    const open = mergeChanges([], changesOf(before, without), TODAY);
    expect(open).toMatchObject([{ kind: "cancelled", date: "2026-11-24" }]);
    expect(mergeChanges(open, changesOf(without, before), TODAY)).toEqual([]);
  });

  it("drops changes of past days and keeps the rest by date", () => {
    const [, later] = edited("2026-11-24", { room: "Hörsaal 21" });
    const open = mergeChanges(first, changesOf(stored, later), TODAY);
    expect(open.map((c) => c.date)).toEqual(["2026-11-17", "2026-11-24"]);
    expect(mergeChanges(open, [], "2026-11-18").map((c) => c.date)).toEqual(["2026-11-24"]);
  });
});

describe("shownChanges", () => {
  const [stored, cancelled] = edited("2026-11-17", { status: "cancelled" });
  const open = changesOf(stored, cancelled);

  it("keeps a change while the student's timetable has its session, also at the merge's c.t. times", () => {
    expect(shownChanges(open, cancelled)).toHaveLength(1);
    const ct = timetable(cancelled.sessions.map((s) => ({ ...s, startMinute: 615, endMinute: 705 })));
    expect(shownChanges(open, ct)).toHaveLength(1);
  });

  it("shows a date gone while the series is in the timetable without it that day", () => {
    const before = timetable(weekly(lecture.id, DATES).map((s) => ({ ...s, appointment: "a" })));
    const without = timetable(before.sessions.filter((s) => s.date !== "2026-11-24"));
    const gone = changesOf(before, without);
    expect(shownChanges(gone, without)).toHaveLength(1);
    expect(shownChanges(gone, before)).toEqual([]);
    expect(shownChanges(gone, timetable([]))).toEqual([]);
  });

  it("keeps a date gone a cancellation when the source later writes it as cancelled", () => {
    const before = timetable(weekly(lecture.id, DATES).map((s) => ({ ...s, appointment: "a" })));
    const without = timetable(before.sessions.filter((s) => s.date !== "2026-11-24"));
    const gone = changesOf(before, without);
    const written = timetable(before.sessions.map((s) => (s.date === "2026-11-24" ? { ...s, status: "cancelled" as const } : s)));
    expect(shownChanges(gone, written)).toHaveLength(1);
  });

  it("drops it for a hidden series and where the merge took another source's session", () => {
    expect(shownChanges(open, { ...cancelled, hiddenSeries: new Set([lecture.id]) })).toEqual([]);
    expect(shownChanges(open, timetable(cancelled.sessions.filter((s) => s.date !== "2026-11-17")))).toEqual([]);
  });
});

describe("changeGroups", () => {
  it("puts one course's same change on several days together", () => {
    const before = timetable(weekly(lecture.id, DATES));
    const after = timetable(before.sessions.map((s) => (s.date > TODAY ? { ...s, room: "Hörsaal 21" } : s)));
    const changes: SessionChange[] = [...changesOf(before, after), ...changesOf(...edited("2026-11-24", { status: "cancelled" }))];
    const groups = changeGroups(changes);
    expect(groups.map((g) => [g.first.kind, g.dates])).toEqual([
      ["moved", ["2026-11-17", "2026-11-24", "2026-12-01", "2026-12-08"]],
      ["cancelled", ["2026-11-24"]],
    ]);
  });
});
