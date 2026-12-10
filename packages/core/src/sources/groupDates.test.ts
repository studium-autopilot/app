import { describe, expect, it } from "vitest";
import type { CourseSeries, Session, StudyEvent } from "../events/types";
import type { Timetable } from "../study/timetable/sessions";
import { courseToPick, firstUnsure, forMyGroups, groupCourseKey, groupDateKey, myGroupDays, unsureSiblings } from "./groupDates";
import { courseGroups, NO_GROUP, type IliasGroupText } from "./myGroups";

// Invented module X100 with tutorials on Tuesday (groups 1, 2), Wednesday (3) and Thursday (4) in WS 2026/27; a sheet is due a day
// and a half before one's tutorial at 12:00, so Tuesday groups hand in on Sunday, Wednesday on Monday, Thursday on Tuesday.
const SEMESTER = "WS 2026/27";
const KEY = `${SEMESTER}|X100|tutorial`;
const tutorial = (group: string): CourseSeries => ({
  id: `central:x100-t${group}`, source: "central", moduleCode: "X100", kind: "tutorial", title: "Übung zu Beispielökonomik", group, semester: SEMESTER,
});
const session = (seriesId: string, date: string, start = 600): Session => ({ seriesId, date, startMinute: start, endMinute: start + 120, online: false, status: "normal" });
const CENTRAL: Timetable = {
  series: ["1", "2", "3", "4"].map(tutorial),
  sessions: [
    session("central:x100-t1", "2026-11-03"),
    session("central:x100-t2", "2026-11-03", 840),
    session("central:x100-t3", "2026-11-04"),
    session("central:x100-t4", "2026-11-05"),
  ],
};
const NO_ALMA: Timetable = { series: [], sessions: [] };
const ilias = (title: string): IliasGroupText => ({ title, description: "", moduleCode: "X100", semester: null });
const days = (choices: ReadonlyMap<string, string> = new Map(), groups: readonly IliasGroupText[] = [], alma = NO_ALMA, central = CENTRAL) =>
  myGroupDays(courseGroups(central, alma, groups, choices, SEMESTER), alma);
// Alma cancelled the Thursday group 4: its series and its session.
const THURSDAY_CANCELLED: Timetable = {
  series: CENTRAL.series.map((series) => (series.id === "central:x100-t4" ? { ...series, cancelled: true } : series)),
  sessions: CENTRAL.sessions.map((s) => (s.seriesId === "central:x100-t4" ? { ...s, status: "cancelled" } : s)),
};

const sheet = (tag: "Sa" | "Mo" | "Di" | "Mi" | "Do", weekday: number, date: string, title = "X100 Beispiel: Abgabe Blatt 3"): StudyEvent => ({
  id: `central:${date}-${title.toLowerCase().replace(/\W+/g, "-")}-${tag.toLowerCase()}`, source: "central", title: `${title} (Tutorium ${tag})`, category: "deadline",
  start: date, startMinute: 720, moduleCode: "X100", optional: false, estimated: false, resit: false, interimTest: false, cancelled: false,
  forGroups: { kind: "tutorial", weekday },
});
const SUNDAY = sheet("Di", 2, "2026-11-22");
const MONDAY = sheet("Mi", 3, "2026-11-23");
const TUESDAY = sheet("Do", 4, "2026-11-24");
const OTHER: StudyEvent = { ...SUNDAY, id: "central:klausur", title: "Klausur X100 Beispiel", category: "exam", start: "2027-02-08" };
delete (OTHER as { forGroups?: unknown }).forGroups;
const SHEET = [OTHER, SUNDAY, MONDAY, TUESDAY];

describe("the student's group weekday per course", () => {
  it("is the picked group's, ILIAS's group's, or the weekday Alma's timetable has the student's group on", () => {
    expect(days(new Map([[KEY, "central:x100-t3"]])).get(KEY)).toBe(3);
    expect(days(new Map(), [ilias("Gruppe 7: Donnerstag 10 - 12")]).get(KEY)).toBe(4);
    const alma: Timetable = {
      series: [{ id: "alma:x100-tutorium", source: "alma", moduleCode: "X100", kind: "tutorial", title: "Übung zu Beispielökonomik", semester: SEMESTER }],
      sessions: [session("alma:x100-tutorium", "2026-11-03"), session("alma:x100-tutorium", "2026-11-10")],
    };
    expect(days(new Map(), [], alma).get(KEY)).toBe(2);
  });

  it("is unknown without a group, and none for a student who attends none of the groups", () => {
    expect(days().has(KEY)).toBe(false);
    expect(days(new Map([[KEY, NO_GROUP]])).get(KEY)).toBeNull();
  });

  // Review 23.11. (B1): a group Alma cancelled still counted as theirs, so its weekday's date (Tue) stood alone and the
  // student's real one (another group's, Sun) was gone; and "Gruppe wählen" stayed hidden.
  it("is unknown when Alma cancelled the student's group, picked or named by ILIAS: they attend another one now", () => {
    expect(days(new Map([[KEY, "central:x100-t4"]]), [], NO_ALMA, THURSDAY_CANCELLED).has(KEY)).toBe(false);
    const named = courseGroups(THURSDAY_CANCELLED, NO_ALMA, [ilias("Gruppe 4: Donnerstag 10 - 12")], new Map(), SEMESTER);
    expect(named[0]?.mine).toMatchObject({ seriesId: "central:x100-t4", via: "ilias", cancelled: true });
    expect(days(new Map(), [ilias("Gruppe 4: Donnerstag 10 - 12")], NO_ALMA, THURSDAY_CANCELLED).has(KEY)).toBe(false);
    // Once they pick a running group, it is theirs.
    expect(days(new Map([[KEY, "central:x100-t3"]]), [ilias("Gruppe 4: Donnerstag 10 - 12")], NO_ALMA, THURSDAY_CANCELLED).get(KEY)).toBe(3);
  });

  it("names no weekday for an Alma group that meets on two", () => {
    const alma: Timetable = {
      series: [{ id: "alma:x100-tutorium", source: "alma", moduleCode: "X100", kind: "tutorial", title: "Übung zu Beispielökonomik", semester: SEMESTER }],
      sessions: [session("alma:x100-tutorium", "2026-11-03"), session("alma:x100-tutorium", "2026-11-05")],
    };
    expect(days(new Map(), [], alma).has(KEY)).toBe(false);
  });

  // Review round 2, 23.11. (3): of two Alma groups the last in Alma's order counted, so the order decided which date stayed, and
  // with the Tuesday and the Thursday group in that order Sunday's date (the Tuesday groups') was gone.
  it("names none while Alma has the student in groups on two weekdays, in either order: every date stays, and Sunday's rings", () => {
    const series = (id: string): Timetable["series"][number] => ({ id, source: "alma", moduleCode: "X100", kind: "tutorial", title: "Übung zu Beispielökonomik", semester: SEMESTER });
    const sessions = [session("alma:di", "2026-11-03"), session("alma:di", "2026-11-10"), session("alma:do", "2026-11-05"), session("alma:do", "2026-11-12")];
    for (const order of [["alma:di", "alma:do"], ["alma:do", "alma:di"]]) {
      const alma: Timetable = { series: order.map(series), sessions };
      expect(days(new Map(), [], alma).has(KEY), order.join()).toBe(false);
      const kept = forMyGroups(SHEET, days(new Map(), [], alma));
      expect(kept.map((event) => [event.id, Boolean(event.forGroups?.unsure)]), order.join()).toEqual([[OTHER.id, false], ...[SUNDAY, MONDAY, TUESDAY].map((e) => [e.id, true])]);
      expect(firstUnsure(kept, (event) => ({ event })).map((event) => event.id)).toEqual([OTHER.id, SUNDAY.id]);
    }
    // Two groups on one weekday name it.
    const tuesdays: Timetable = { series: ["alma:di", "alma:di-2"].map(series), sessions: [session("alma:di", "2026-11-03"), session("alma:di-2", "2026-11-03", 840)] };
    expect(days(new Map(), [], tuesdays).get(KEY)).toBe(2);
  });
});

describe("dates for the student's own groups", () => {
  it("keep only the own weekday's date, as it is, and leave every other date alone", () => {
    const kept = forMyGroups(SHEET, days(new Map([[KEY, "central:x100-t3"]])));
    expect(kept).toEqual([OTHER, MONDAY]);
    expect(kept[1]).toBe(MONDAY);
  });

  it("keep every weekday's date, marked unsure, while the group isn't known", () => {
    const kept = forMyGroups(SHEET, days());
    expect(kept.map((event) => event.id)).toEqual(SHEET.map((event) => event.id));
    // Due on Sunday, Monday and Tuesday for the tutorials of the week from Tuesday 24.11. on: one sheet across the weekend.
    expect(kept.slice(1).map((event) => event.forGroups)).toEqual([2, 3, 4].map((weekday) => ({ kind: "tutorial", weekday, unsure: { week: "2026-11-24" } })));
    expect(kept[0]).toBe(OTHER);
  });

  it("keep none for a student who attends none of the groups", () => {
    expect(forMyGroups(SHEET, days(new Map([[KEY, NO_GROUP]])))).toEqual([OTHER]);
  });

  it("keep them all, unsure, when the own weekday has no date of its own: nothing goes silently", () => {
    const kept = forMyGroups([SUNDAY, MONDAY], days(new Map([[KEY, "central:x100-t4"]])));
    expect(kept.map((event) => event.forGroups?.unsure)).toEqual([{ week: "2026-11-24" }, { week: "2026-11-24" }]);
  });

  it("group one sheet's dates by module, kind, semester, title without its remarks, and week of tutorials", () => {
    const keys = (events: readonly StudyEvent[]) => new Set(forMyGroups(events, days()).map(groupDateKey));
    const cancelled = { ...MONDAY, title: `${MONDAY.title} (abgesagt)` };
    expect(keys([SUNDAY, cancelled, TUESDAY]).size).toBe(1);
    expect(keys([SUNDAY, sheet("Di", 2, "2026-11-29", "X100 Beispiel: Abgabe Blatt 4")]).size).toBe(2);
    expect(groupDateKey(OTHER)).toBeUndefined();
    // A date the student's group is known for is no unsure one.
    expect(groupDateKey(SUNDAY)).toBeUndefined();
  });

  // Review round 2, 23.11. (1): one title's sheets of every week were one, so while the group wasn't known a tick on week 1's
  // sheet ticked week 2's too, and week 2's never rang.
  it("keep the same title's sheets a week apart, and a sheet due across the weekend whole", () => {
    const title = "X100 Beispiel: Abgabe Übungsblatt";
    const week1 = [sheet("Di", 2, "2026-11-22", title), sheet("Mi", 3, "2026-11-23", title), sheet("Do", 4, "2026-11-24", title)];
    const week2 = [sheet("Di", 2, "2026-11-29", title), sheet("Mi", 3, "2026-11-30", title), sheet("Do", 4, "2026-12-01", title)];
    const unsure = forMyGroups([...week1, ...week2], days());
    const siblings = unsureSiblings(unsure);
    expect(siblings.get(week1[1]?.id ?? "")?.map((event) => event.id)).toEqual([week1[0]?.id, week1[2]?.id]);
    expect(siblings.get(week2[0]?.id ?? "")?.map((event) => event.id)).toEqual([week2[1]?.id, week2[2]?.id]);
    expect(firstUnsure(unsure, (event) => ({ event })).map((event) => event.id)).toEqual([week1[0]?.id, week2[0]?.id]);
  });

  // The same for tutorials on Saturday and Monday, due on Thursday (Saturday's) and Saturday (Monday's): the tutorials of one
  // sheet span the weekend. In the week of 05.12. Thursday's date is missing.
  it("keep a sheet for tutorials on Saturday and Monday whole, and the next week's apart", () => {
    const title = "X100 Beispiel: Abgabe Übungsblatt";
    const dates = [
      sheet("Sa", 6, "2026-11-26", title),
      sheet("Mo", 1, "2026-11-28", title),
      sheet("Mo", 1, "2026-12-05", title),
      sheet("Sa", 6, "2026-12-10", title),
      sheet("Mo", 1, "2026-12-12", title),
    ];
    const unsure = forMyGroups(dates, days());
    const siblings = unsureSiblings(unsure);
    expect(dates.map((date) => siblings.get(date.id)?.map((other) => other.start))).toEqual([["2026-11-28"], ["2026-11-26"], [], ["2026-12-12"], ["2026-12-10"]]);
    expect(unsure.map((event) => event.forGroups?.unsure?.week)).toEqual(["2026-11-28", "2026-11-28", "2026-12-05", "2026-12-12", "2026-12-12"]);
  });

  it("keep every weekday's date, unsure, when Alma cancelled the student's group, and offer that course's picker", () => {
    const cancelled = courseGroups(THURSDAY_CANCELLED, NO_ALMA, [], new Map([[KEY, "central:x100-t4"]]), SEMESTER);
    expect(cancelled[0]?.mine).toMatchObject({ seriesId: "central:x100-t4", cancelled: true });
    const kept = forMyGroups(SHEET, myGroupDays(cancelled, NO_ALMA));
    expect(kept.map((event) => [event.id, event.forGroups?.unsure])).toEqual([[OTHER.id, undefined], ...[SUNDAY, MONDAY, TUESDAY].map((e) => [e.id, { week: "2026-11-24" }])]);
    expect(courseToPick(kept[1] as StudyEvent, cancelled)?.key).toBe(KEY);
  });

  it("offer the picker only while the group isn't known and the student hasn't declined the course", () => {
    const course = (choices: ReadonlyMap<string, string>) => courseGroups(CENTRAL, NO_ALMA, [], choices, SEMESTER);
    const [unsure] = forMyGroups([SUNDAY], days());
    if (!unsure) throw new Error("no date");
    expect(courseToPick(unsure, course(new Map()))?.key).toBe(KEY);
    expect(courseToPick(unsure, course(new Map([[KEY, "central:x100-t3"]])))).toBeUndefined();
    expect(courseToPick(unsure, course(new Map([[KEY, NO_GROUP]])))).toBeUndefined();
    expect(courseToPick(SUNDAY, course(new Map()))).toBeUndefined();
  });

  it("belong to the course whose group decides them, the group picker's", () => {
    expect([SUNDAY, MONDAY, TUESDAY].map(groupCourseKey)).toEqual([KEY, KEY, KEY]);
    expect(courseGroups(CENTRAL, NO_ALMA, [], new Map(), SEMESTER).map((course) => course.key)).toEqual([KEY]);
    expect(groupCourseKey(OTHER)).toBeUndefined();
  });
});

// Review round 3, 23.11. (latent): under a title without the sheet's number, two dates of one weekday's groups before the same
// tutorial fell into one sheet, so a tick on one ticked the other, and its reminder stayed off.
describe("a sheet with two dates for one weekday's groups", () => {
  const TITLE = "X100 Beispiel: Abgabe Übungsblatt";
  const ids = (events: readonly StudyEvent[]) => events.map((event) => event.id);

  it("is no one hand-in: each of its dates stands alone, unsure, and reminds", () => {
    // Two sheets before one tutorial: the Tuesday groups hand in one on Sunday and one on Tuesday.
    const dates = [sheet("Di", 2, "2026-11-22", TITLE), sheet("Di", 2, "2026-11-24", TITLE), sheet("Mi", 3, "2026-11-23", TITLE), sheet("Do", 4, "2026-11-24", TITLE)];
    const unsure = forMyGroups(dates, days());
    expect(unsure.map((event) => event.forGroups?.unsure)).toEqual([{}, {}, {}, {}]);
    expect(unsureSiblings(unsure).size).toBe(0);
    expect(unsure.map(groupDateKey)).toEqual([undefined, undefined, undefined, undefined]);
    expect(ids(firstUnsure(unsure, (event) => ({ event })))).toEqual(ids(dates));
  });

  it("leaves the week before as it was when a holiday moves a date into the next week", () => {
    // Sheet 2's Thursday date moves from Tuesday 24.11. to Monday 30.11., next to sheet 3's.
    const [di2, mi2, do2] = [sheet("Di", 2, "2026-11-22", TITLE), sheet("Mi", 3, "2026-11-23", TITLE), sheet("Do", 4, "2026-11-30", TITLE)];
    const third = [sheet("Di", 2, "2026-11-29", TITLE), sheet("Mi", 3, "2026-11-30", TITLE), sheet("Do", 4, "2026-12-01", TITLE)];
    const siblings = unsureSiblings(forMyGroups([di2, mi2, do2, ...third], days()));
    expect([...siblings].map(([id, others]) => [id, ids(others)])).toEqual([
      [di2.id, [mi2.id]],
      [mi2.id, [di2.id]],
    ]);
  });
});

describe("a sheet's unsure dates", () => {
  it("are one hand-in: each lists the sheet's other weekdays' dates, a date the group is known for none", () => {
    const unsure = forMyGroups(SHEET, days());
    const siblings = unsureSiblings(unsure);
    expect([...siblings].map(([id, others]) => [id, others.map((event) => event.id)])).toEqual([
      [SUNDAY.id, [MONDAY.id, TUESDAY.id]],
      [MONDAY.id, [SUNDAY.id, TUESDAY.id]],
      [TUESDAY.id, [SUNDAY.id, MONDAY.id]],
    ]);
    expect(unsureSiblings(forMyGroups(SHEET, days(new Map([[KEY, "central:x100-t3"]])))).size).toBe(0);
    const next = forMyGroups([sheet("Di", 2, "2026-11-29", "X100 Beispiel: Abgabe Blatt 4")], days());
    expect(unsureSiblings([...unsure, ...next]).get(next[0]?.id ?? "")).toEqual([]);
  });
});

describe("the first unsure date of a sheet", () => {
  const unsure = forMyGroups(SHEET, days());
  const at = (event: StudyEvent) => ({ event, day: event.start, minute: event.startMinute });

  it("is the only one of the sheet that stays; other items stay as they are", () => {
    expect(firstUnsure(unsure, at).map((event) => event.id)).toEqual([OTHER.id, SUNDAY.id]);
  });

  it("is the next one once the earliest is gone (over or ticked off)", () => {
    expect(firstUnsure(unsure.filter((event) => event.id !== SUNDAY.id), at).map((event) => event.id)).toEqual([OTHER.id, MONDAY.id]);
  });

  it("is one per sheet, and a date the student's group is known for is no unsure one", () => {
    const next = forMyGroups([sheet("Di", 2, "2026-11-29", "X100 Beispiel: Abgabe Blatt 4"), sheet("Mi", 3, "2026-11-30", "X100 Beispiel: Abgabe Blatt 4")], days());
    expect(firstUnsure([...unsure, ...next], at).map((event) => event.id)).toEqual([OTHER.id, SUNDAY.id, next[0]?.id]);
    expect(firstUnsure([SUNDAY, MONDAY], at)).toEqual([SUNDAY, MONDAY]);
  });
});
