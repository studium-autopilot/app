// Finding 6 (23.11.): a sheet both in the central data and as an ILIAS exercise was two deadlines everywhere.
import { describe, expect, it } from "vitest";
import type { StudyEvent } from "../../events/types";
import { deadline, eventState, state, studyData } from "../testFixtures";
import { deadlines } from "./deadlines";
import { doneWithTwin, namesSubmission, sameSubmission, submissionTwins } from "./submissionTwins";

const central = (overrides: Partial<StudyEvent> = {}) =>
  deadline("2026-11-29", "B110 BWL: Abgabe Teamblatt IV", { id: "central:blatt-iv", moduleCode: "B110", startMinute: 720, topic: "required", ...overrides });
const ilias = (overrides: Partial<StudyEvent> = {}) =>
  deadline("2026-11-29", "Teamblatt IV", { id: "ilias:exc/9001/submission/abc/2026-11-29", source: "ilias", moduleCode: "B110", startMinute: 720, ...overrides });

describe("submissionTwins", () => {
  it("pair a central deadline and an ILIAS submission of one module, day and time, both ways round", () => {
    const twins = submissionTwins([central(), ilias()]);
    expect(twins.get("central:blatt-iv")?.id).toBe(ilias().id);
    expect(twins.get(ilias().id)?.id).toBe("central:blatt-iv");
  });

  it("pair a period by its end, and ILIAS's end of the day (24:00) with the central data's 23:59", () => {
    const period = central({ start: "2026-11-27", end: "2026-11-29", startMinute: undefined, endMinute: 720 });
    expect(submissionTwins([period, ilias()]).size).toBe(2);
    expect(submissionTwins([central({ startMinute: 23 * 60 + 59 }), ilias({ startMinute: 1440 })]).size).toBe(2);
  });

  it("pair nothing of another module, day or time, nothing untimed, and no window, peer feedback or cancelled date", () => {
    const pairs = (one: StudyEvent, other: StudyEvent) => submissionTwins([one, other]).size;
    expect(pairs(central({ moduleCode: "B180" }), ilias())).toBe(0);
    expect(pairs(central({ start: "2026-11-30" }), ilias())).toBe(0);
    expect(pairs(central({ startMinute: 600 }), ilias())).toBe(0);
    expect(pairs(central({ startMinute: undefined }), ilias())).toBe(0);
    expect(pairs(central({ registration: { kind: "course", until: "2026-11-29", untilMinute: 720 } }), ilias())).toBe(0);
    expect(pairs(central(), ilias({ id: "ilias:exc/9001/feedback/abc/2026-11-29" }))).toBe(0);
    expect(pairs(central({ cancelled: true }), ilias())).toBe(0);
  });

  it("pair none of a key that holds two of a source: two ILIAS sheets due together are two things", () => {
    const second = ilias({ id: "ilias:exc/9002/submission/def/2026-11-29", title: "Teamblatt V" });
    expect(submissionTwins([central(), ilias(), second]).size).toBe(0);
    expect(submissionTwins([central(), central({ id: "central:other" }), ilias()]).size).toBe(0);
  });

  // Review 23.11. (T1-1): module, day and time alone paired these, and a tick on the central one silenced the ILIAS sheet.
  it("pair only a central title that names a submission, and not one of another sheet number", () => {
    const pairs = (one: StudyEvent, other: StudyEvent) => submissionTwins([one, other]).size;
    expect(pairs(central(), ilias({ title: "Teamblatt 5" }))).toBe(0);
    const abmeldung = central({ title: "B110 BWL: Abmeldung von der Klausur", startMinute: 23 * 60 + 59 });
    expect(pairs(abmeldung, ilias({ title: "Übungsblatt 6", startMinute: 1440 }))).toBe(0);
    expect(pairs(central({ title: "B110 BWL: Anmeldung zur Hausarbeit" }), ilias())).toBe(0);
    expect(pairs(central({ title: "B110 BWL: Klausureinsicht" }), ilias())).toBe(0);
  });

  it("pair a sheet's Roman numeral with ILIAS's number, and a title without a number only with one without", () => {
    const pairs = (one: StudyEvent, other: StudyEvent) => submissionTwins([one, other]).size;
    expect(pairs(central({ title: "B110 BWL: Abgabe Tutoriumsblatt XII" }), ilias({ title: "Tutoriumsblatt 12" }))).toBe(2);
    expect(pairs(central({ title: "B110 BWL: Abgabe Tutoriumsblatt XII" }), ilias({ title: "Tutoriumsblatt 11" }))).toBe(0);
    expect(pairs(central({ title: "B110 BWL: Abgabe der Hausarbeit" }), ilias({ title: "Hausarbeit" }))).toBe(2);
    expect(pairs(central({ title: "B110 BWL: Abgabe" }), ilias({ title: "Teamblatt 5" }))).toBe(0);
    expect(pairs(central({ title: "B110 BWL: Abgabe" }), ilias({ title: "Abgabe" }))).toBe(2);
  });

  // Review 23.11. (round 3, S-1): a central number the reader can't read counted as none, so it took any ILIAS sheet's tick.
  it("pair no central sheet whose number the app can't read with a numbered ILIAS sheet", () => {
    const pairs = (one: StudyEvent, other: StudyEvent) => submissionTwins([one, other]).size;
    const unread = ["Problem Set 3", "Quiz 3", "Fallstudie 3", "Tutoriumsblatt iii", "Tutoriumsblatt IIIa", "Tutoriumsblatt (III)", "Tutoriumsblatt Nummer 3"];
    for (const sheet of unread) {
      const title = `B110 BWL: Abgabe ${sheet}`;
      for (const other of ["Tutoriumsblatt 4", "Tutoriumsblatt IV", "Blatt 4", "Tutoriumsblatt 3"]) {
        expect(pairs(central({ title }), ilias({ title: other })), `${title} / ${other}`).toBe(0);
      }
    }
  });

  // Review 23.11. (round 3, B1): ILIAS's Roman or unread number counted as none, so the central sheet III took sheet IV's tick.
  it("pair a numbered central sheet only with an ILIAS title of that number, Roman in ILIAS too", () => {
    const pairs = (one: StudyEvent, other: StudyEvent) => submissionTwins([one, other]).size;
    const third = central({ title: "B110 BWL: Abgabe Tutoriumsblatt III (Tutorium Do)", start: "2026-11-27", end: "2026-11-29", startMinute: undefined, endMinute: 720 });
    for (const title of ["Tutoriumsblatt IV", "Blatt IV", "Problem Set 4", "Quiz 4", "Problem Set 3", "Abgabe"]) {
      expect(pairs(third, ilias({ title })), title).toBe(0);
    }
    for (const title of ["Tutoriumsblatt III", "Tutoriumsblatt 3", "Übungsblatt III", "3. Übungsblatt"]) {
      expect(pairs(third, ilias({ title })), title).toBe(2);
    }
    expect(pairs(central(), ilias({ title: "Teamblatt V" }))).toBe(0);
    expect(pairs(central(), ilias({ title: "Teamblatt 4" }))).toBe(2);
  });

  // Review 23.11. (T1-3): a tick on the freiwillig central entry ended the Pflicht ILIAS reminder.
  it("pair no voluntary central date with an ILIAS submission", () => {
    expect(submissionTwins([central({ optional: true }), ilias()]).size).toBe(0);
  });

  // Review 23.11. (round 3, N1, S1): only "not voluntary" was checked, and a to-do paired as a deadline.
  it("pair no central date that isn't Pflicht, and no to-do", () => {
    for (const topic of ["courses", "career", undefined] as const) {
      expect(submissionTwins([central({ topic }), ilias()]).size, String(topic)).toBe(0);
    }
    const toDo = central({ title: "B110 BWL: Korrektur Teamblatt IV ansehen", lookUp: true });
    expect(submissionTwins([toDo, ilias()]).size).toBe(0);
    expect(submissionTwins([{ ...toDo, lookUp: undefined }, ilias()]).size).toBe(2);
  });

  it("name the pair by the central half, ILIAS's when the central one is only the cohort's word", () => {
    expect(namesSubmission(central(), ilias())).toBe(true);
    expect(namesSubmission(ilias(), central())).toBe(false);
    const rumour = central({ unofficial: true, estimated: true });
    expect(namesSubmission(rumour, ilias())).toBe(false);
    expect(namesSubmission(ilias(), rumour)).toBe(true);
  });
});

describe("one submission, one tick", () => {
  const today = "2026-11-23";
  const modules = [state("B110", { status: "running" })];

  it("takes both halves out of the deadlines when either is ticked, and keeps each with its twin while open", () => {
    const open = deadlines(studyData({ events: [central(), ilias()], modules }), today);
    expect(open.map((d) => [d.event.id, d.twin?.id])).toEqual([
      ["central:blatt-iv", ilias().id],
      [ilias().id, "central:blatt-iv"],
    ]);
    for (const id of ["central:blatt-iv", ilias().id]) {
      expect(deadlines(studyData({ events: [central(), ilias()], modules, eventStates: [eventState(id, { done: true })] }), today)).toEqual([]);
    }
  });

  it("keeps ILIAS's sheet IV in the deadlines once the central sheet III is ticked", () => {
    const third = central({ title: "B110 BWL: Abgabe Tutoriumsblatt III (Tutorium Do)" });
    const fourth = ilias({ title: "Tutoriumsblatt IV" });
    const ticked = studyData({ events: [third, fourth], modules, eventStates: [eventState(third.id, { done: true })] });
    expect(deadlines(ticked, today).map((d) => [d.event.id, d.twin])).toEqual([[fourth.id, undefined]]);
  });

  it("counts a twin's tick for the month too, and a hidden half leaves the other on its own", () => {
    const done = doneWithTwin([central(), ilias()], [eventState(ilias().id, { done: true })]);
    expect(done(central())).toBe(true);
    const hidden = studyData({ events: [central(), ilias()], modules, eventStates: [eventState(ilias().id, { hidden: true })] });
    expect(deadlines(hidden, today).map((d) => [d.event.id, d.twin])).toEqual([["central:blatt-iv", undefined]]);
  });
});

// Review 23.11. (S4): while the student's group isn't known, ticking one of a sheet's dates per tutorial weekday left the others
// open, and they rang next for a sheet already handed in.
describe("a sheet's dates per tutorial weekday while the group isn't known", () => {
  const today = "2026-11-20";
  const modules = [state("B110", { status: "running" })];
  const day = (tag: string, weekday: number, date: string): StudyEvent =>
    central({ id: `central:${date}-blatt-iii-${tag}`, title: `B110 BWL: Abgabe Tutoriumsblatt III (Tutorium ${tag})`, start: date, forGroups: { kind: "tutorial", weekday, unsure: { week: "2026-11-24" } } });
  const dates = [day("Di", 2, "2026-11-22"), day("Mi", 3, "2026-11-23"), day("Do", 4, "2026-11-24")];
  const [sunday, monday, tuesday] = dates as [StudyEvent, StudyEvent, StudyEvent];
  // ILIAS's exercise, due with the Thursday groups: Tuesday's date's twin.
  const sheet = ilias({ title: "Tutoriumsblatt III", start: "2026-11-24" });
  const events = [...dates, sheet];

  it("are one submission with ILIAS's twin of one of them", () => {
    const same = sameSubmission(events);
    expect(same(sunday).map((e) => e.id)).toEqual([monday.id, tuesday.id, sheet.id]);
    expect(same(sheet).map((e) => e.id)).toEqual([sunday.id, monday.id, tuesday.id]);
    // Known group: the other dates are gone (`forMyGroups`), and the date stands with its twin alone.
    const known = { ...tuesday, forGroups: { kind: "tutorial" as const, weekday: 4 } };
    expect(sameSubmission([known, sheet])(known).map((e) => e.id)).toEqual([sheet.id]);
  });

  it("all leave the deadlines, ILIAS's too, when any one of them is ticked", () => {
    expect(deadlines(studyData({ events, modules }), today)).toHaveLength(4);
    for (const id of [sunday.id, monday.id, sheet.id]) {
      expect(deadlines(studyData({ events, modules, eventStates: [eventState(id, { done: true })] }), today), id).toEqual([]);
      const done = doneWithTwin(events, [eventState(id, { done: true })]);
      expect(events.map(done), id).toEqual([true, true, true, true]);
    }
  });
});
