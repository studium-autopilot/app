// A sheet due per tutorial weekday (central `fuer`, 23.11.): each group rings its own date; without a known group only the first
// (and the one ILIAS's submission rides on), and one tick is the whole sheet's.
import { describe, expect, it } from "vitest";
import { berlinToUtc, bundledCatalog, forMyGroups, publishedCalendar, type MyGroupDays, type StudyData, type StudyEvent } from "@studium-autopilot/core";
import type { RemindedMark } from "../data/deviceRepo";
import { dateChanges } from "./dateChanges";
import { planNotifications, remindedDates } from "./notificationPlan";
import { notificationText } from "./notificationText";

// Invented B110 sheet in the real shape: due a day and a half before one's tutorial at 12:00, so Tuesday groups hand in on
// Sunday, Wednesday groups on Monday, Thursday groups on Tuesday; one entry per weekday with its own title and id.
const KEY = "WS 2026/27|B110|tutorial";
const sheet = (tag: "Di" | "Mi" | "Do", weekday: number, start: string, title = "B110 BWL: Abgabe Blatt 3"): StudyEvent => ({
  id: `central:${start}-b110-blatt-3-tutorium-${tag.toLowerCase()}`, source: "central", title: `${title} (Tutorium ${tag})`, category: "deadline",
  start, startMinute: 720, place: "ILIAS-Kurs B110", moduleCode: "B110", topic: "required", optional: false, estimated: true, resit: false,
  interimTest: false, cancelled: false, forGroups: { kind: "tutorial", weekday },
});
const SHEETS = [sheet("Di", 2, "2026-11-22"), sheet("Mi", 3, "2026-11-23"), sheet("Do", 4, "2026-11-24")];
const [SUNDAY, MONDAY, TUESDAY] = SHEETS as [StudyEvent, StudyEvent, StudyEvent];

/** The study data a first-semester student's reminders read, the sheet's dates as `forMyGroups` leaves them for `days`. */
function data(days: MyGroupDays, events: readonly StudyEvent[] = SHEETS, done: readonly string[] = []): StudyData {
  return {
    catalog: bundledCatalog(),
    calendar: publishedCalendar(),
    profile: { studyStart: "WS 2026/27", track: "economics", leaveSemesters: [] },
    modules: [],
    events: forMyGroups(events, days),
    eventStates: done.map((eventId) => ({ eventId, done: true, hidden: false, updatedAt: 0 })),
    courses: [],
  };
}
const UNKNOWN: MyGroupDays = new Map();
const group = (weekday: number): MyGroupDays => new Map([[KEY, weekday]]);
const plan = (days: MyGroupDays, today: string, minute: number, done: readonly string[] = []) =>
  planNotifications(data(days, SHEETS, done), today, berlinToUtc(today, minute)).map((p) => [p.kind, p.event.id, p.at]);

describe("a sheet due per tutorial weekday", () => {
  it("rings each group its own date: the evening before at 18:00 and that morning at 08:00", () => {
    expect(plan(group(2), "2026-11-20", 600)).toEqual([
      ["deadline-eve", SUNDAY.id, berlinToUtc("2026-11-21", 18 * 60)],
      ["deadline-day", SUNDAY.id, berlinToUtc("2026-11-22", 8 * 60)],
    ]);
    expect(plan(group(3), "2026-11-20", 600)).toEqual([
      ["deadline-eve", MONDAY.id, berlinToUtc("2026-11-22", 18 * 60)],
      ["deadline-day", MONDAY.id, berlinToUtc("2026-11-23", 8 * 60)],
    ]);
    expect(plan(group(4), "2026-11-20", 600)).toEqual([
      ["deadline-eve", TUESDAY.id, berlinToUtc("2026-11-23", 18 * 60)],
      ["deadline-day", TUESDAY.id, berlinToUtc("2026-11-24", 8 * 60)],
    ]);
    const [eve, day] = planNotifications(data(group(3)), "2026-11-20", berlinToUtc("2026-11-20", 600)).map((p) => notificationText(p));
    expect([eve?.body, day?.body]).toEqual(["B110 BWL: Abgabe Blatt 3 (Tutorium Mi) morgen, 12:00", "B110 BWL: Abgabe Blatt 3 (Tutorium Mi) heute, 12:00"]);
  });

  it("rings only the first open date while the group isn't known, never a later one too", () => {
    expect(plan(UNKNOWN, "2026-11-20", 600)).toEqual([
      ["deadline-eve", SUNDAY.id, berlinToUtc("2026-11-21", 18 * 60)],
      ["deadline-day", SUNDAY.id, berlinToUtc("2026-11-22", 8 * 60)],
    ]);
    // Sunday's is over by Monday 07:00: then Monday's is the first, and Tuesday's still waits.
    expect(plan(UNKNOWN, "2026-11-23", 7 * 60)).toEqual([["deadline-day", MONDAY.id, berlinToUtc("2026-11-23", 8 * 60)]]);
  });

  // Review 23.11. (S4): a tick on Sunday's date left Monday's to ring next, for a sheet already handed in.
  it("rings none of the dates once any one of them is ticked off: they are one sheet", () => {
    for (const id of [SUNDAY.id, MONDAY.id, TUESDAY.id]) expect(plan(UNKNOWN, "2026-11-20", 600, [id]), id).toEqual([]);
  });

  // Review 23.11. (B2, with the submission twins): the date ILIAS's exercise pairs with was dropped as a later one, and ILIAS's
  // own reminders, which ring only through it, went with it.
  it("rings the date that carries the student's ILIAS submission too, while the group isn't known", () => {
    const ilias: StudyEvent = {
      id: "ilias:exc/9001/submission/abc/2026-11-24", source: "ilias", title: "Tutoriumsblatt 3", category: "deadline", start: "2026-11-24", startMinute: 720,
      moduleCode: "B110", optional: false, estimated: false, resit: false, interimTest: false, cancelled: false,
    };
    const items = remindedDates(data(UNKNOWN, [...SHEETS, ilias]), "2026-11-20");
    expect(items.map((item) => [item.event.id, item.twin?.event.id])).toEqual([[SUNDAY.id, undefined], [TUESDAY.id, ilias.id]]);
    const planned = planNotifications(data(UNKNOWN, [...SHEETS, ilias]), "2026-11-20", berlinToUtc("2026-11-20", 600)).map((p) => [p.kind, p.event.id, p.at]);
    expect(planned).toEqual([
      ["deadline-eve", SUNDAY.id, berlinToUtc("2026-11-21", 18 * 60)],
      ["deadline-day", SUNDAY.id, berlinToUtc("2026-11-22", 8 * 60)],
      ["deadline-eve", TUESDAY.id, berlinToUtc("2026-11-23", 18 * 60)],
      ["deadline-day", TUESDAY.id, berlinToUtc("2026-11-24", 8 * 60)],
    ]);
    // Known group, as before: the Thursday groups' date rings once, with ILIAS's sheet.
    expect(remindedDates(data(group(4), [...SHEETS, ilias]), "2026-11-20").map((item) => [item.event.id, item.twin?.event.id])).toEqual([[TUESDAY.id, ilias.id]]);
  });

  it("rings the first date of each sheet, and dates of other kinds as before", () => {
    const next = [sheet("Di", 2, "2026-11-29", "B110 BWL: Abgabe Blatt 4"), sheet("Mi", 3, "2026-11-30", "B110 BWL: Abgabe Blatt 4")];
    const exam: StudyEvent = { ...SUNDAY, id: "central:klausur", title: "Klausur B110 BWL", category: "exam", start: "2026-12-02", estimated: false };
    delete (exam as { forGroups?: unknown }).forGroups;
    const items = remindedDates(data(UNKNOWN, [...SHEETS, ...next, exam]), "2026-11-20");
    expect(items.map((item) => item.event.id)).toEqual([SUNDAY.id, next[0]?.id, exam.id]);
  });

  // Review round 2, 23.11. (1): a title without a sheet number was one sheet in every week, so while the group wasn't known a tick
  // on this week's dates ticked next week's as well, and next week's sheet never rang.
  it("rings next week's sheet of the same title after a tick on this week's, while the group isn't known", () => {
    const title = "B110 BWL: Abgabe Übungsblatt";
    const week1 = [sheet("Di", 2, "2026-11-22", title), sheet("Mi", 3, "2026-11-23", title), sheet("Do", 4, "2026-11-24", title)];
    const week2 = [sheet("Di", 2, "2026-11-29", title), sheet("Mi", 3, "2026-11-30", title), sheet("Do", 4, "2026-12-01", title)];
    const planned = planNotifications(data(UNKNOWN, [...week1, ...week2], [week1[1]?.id ?? ""]), "2026-11-25", berlinToUtc("2026-11-25", 600));
    expect(planned.map((p) => [p.kind, p.event.id, p.at])).toEqual([
      ["deadline-eve", week2[0]?.id, berlinToUtc("2026-11-28", 18 * 60)],
      ["deadline-day", week2[0]?.id, berlinToUtc("2026-11-29", 8 * 60)],
    ]);
  });

  it("tells no move when the student picks a group, nor when the range over all groups made way for the dates per group", () => {
    const store = (days: MyGroupDays, before: readonly RemindedMark[] | null) => dateChanges(before, remindedDates(data(days), "2026-11-20"), "2026-11-20");
    const first = store(UNKNOWN, null);
    expect(first.marks.map((mark) => mark.key)).toEqual(["deadline|main|central|b110 bwl abgabe blatt 3 tutorium di"]);
    for (const weekday of [2, 3, 4]) expect(store(group(weekday), first.marks).changes).toEqual([]);
    // The export's single range of 22.–24.11. before 23.11., as a device marked it: its key is gone, so nothing compares with it.
    const range: RemindedMark = { key: "deadline|main|central|b110 bwl abgabe blatt 3", from: "2026-11-22", until: "2026-11-24", minute: 720 };
    expect(store(group(4), [range]).changes).toEqual([]);
  });

  it("still tells a real move of the student's own date (an official one: an estimate's never reads as moved)", () => {
    const official = { ...MONDAY, estimated: false };
    const before = dateChanges(null, remindedDates(data(group(3), [SUNDAY, official, TUESDAY]), "2026-11-20"), "2026-11-20").marks;
    const moved = { ...official, start: "2026-11-30" };
    const after = dateChanges(before, remindedDates(data(group(3), [SUNDAY, moved, TUESDAY]), "2026-11-20"), "2026-11-20");
    expect(after.changes.map((change) => [change.what, change.item.event.id, change.before.from])).toEqual([["moved", MONDAY.id, "2026-11-23"]]);
  });
});
