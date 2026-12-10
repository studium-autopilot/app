import { describe, expect, it } from "vitest";
import type { StudyEvent } from "@studium-autopilot/core";
import type { RemindedMark } from "../data/deviceRepo";
import { dateChanges, matchKey } from "./dateChanges";
import type { Reminded } from "./notificationPlan";
import { dateChangesText } from "./notificationText";

const TODAY = "2026-11-22";

function event(fields: Partial<StudyEvent> & Pick<StudyEvent, "id" | "title" | "category" | "start">): StudyEvent {
  return { source: "central", topic: "required", optional: false, estimated: false, resit: false, interimTest: false, cancelled: false, ...fields };
}

const exam = (start: string, minute: number, place?: string, estimated = false): Reminded => ({
  kind: "exam",
  event: event({ id: `central:${start}-klausur-b180`, title: "Klausur B180 Jahresabschluss", category: "exam", start, moduleCode: "B180", estimated }),
  from: start,
  until: start,
  minute,
  ...(place ? { place } : {}),
});
const submission = (date: string): Reminded => ({
  kind: "deadline",
  event: event({ id: `ilias:exc/9001/submission/abc/${date}`, source: "ilias", title: "Übungsblatt 4 Passwort: geheim123", category: "deadline", start: date, moduleCode: "S100" }),
  from: date,
  until: date,
  minute: 720,
});
const diff = (before: readonly RemindedMark[] | null, now: readonly Reminded[], today = TODAY) => dateChanges(before, now, today);
const marks = (items: Reminded[]) => diff(null, items).marks;

describe("dateChanges", () => {
  it("takes the first read as a baseline", () => {
    expect(diff(null, [exam("2027-01-30", 600)]).changes).toEqual([]);
  });

  it("finds an exam moved to another day or time, though its central id carries the day", () => {
    const { changes } = diff(marks([exam("2027-01-30", 600)]), [exam("2027-02-01", 600), submission("2026-11-30")]);
    expect(changes.map((c) => [c.what, c.item.from])).toEqual([["moved", "2027-02-01"]]);
    expect(diff(marks([exam("2027-01-30", 600)]), [exam("2027-01-30", 660)]).changes).toHaveLength(1);
  });

  it("finds an ILIAS deadline moved, matched by its exercise, never by the day in its key", () => {
    const { changes } = diff(marks([submission("2026-11-30")]), [submission("2026-11-27")]);
    expect(changes.map((c) => c.item.event.id)).toEqual(["ilias:exc/9001/submission/abc/2026-11-27"]);
  });

  it("tells an exam's room once the source sets it, and a changed one, never a placeholder", () => {
    expect(diff(marks([exam("2027-01-30", 600, "Raum folgt")]), [exam("2027-01-30", 600, "Kupferbau HS 21")]).changes).toMatchObject([{ what: "room", firstRoom: true }]);
    expect(diff(marks([exam("2027-01-30", 600, "Kupferbau HS 21")]), [exam("2027-01-30", 600, "Kupferbau HS 22")]).changes).toMatchObject([{ what: "room", firstRoom: false }]);
    expect(diff(marks([exam("2027-01-30", 600)]), [exam("2027-01-30", 600, "Raum folgt")]).changes).toEqual([]);
  });

  // Review 23.11.: "tba" matched inside "Brechtbau", so a room there never rang.
  it("reads a placeholder as a whole word only, and tells a room and a move of one refresh both", () => {
    expect(diff(marks([exam("2027-01-30", 600, "Raum folgt")]), [exam("2027-01-30", 600, "Brechtbau Raum 037")]).changes).toMatchObject([{ what: "room", firstRoom: true }]);
    expect(diff(marks([exam("2027-01-30", 600, "Raum folgt")]), [exam("2027-02-01", 600, "Brechtbau Raum 037")]).changes.map((c) => c.what)).toEqual(["moved", "room"]);
  });

  it("never rings an own entry, and tells a resit from the main exam of one title", () => {
    const own: Reminded = { ...exam("2027-01-30", 600), event: event({ id: "own:x", source: "own", title: "Klausur", category: "exam", start: "2027-01-30" }) };
    expect(matchKey(own)).toBeNull();
    const resit: Reminded = { ...exam("2027-04-01", 600), event: { ...exam("2027-04-01", 600).event, resit: true } };
    expect(diff(marks([exam("2027-01-30", 600)]), [resit]).changes).toEqual([]);
  });

  // Review 23.11.: an estimate made official, a time named for the first time and last year's mark read as moves.
  it("takes no estimate replaced by the real date, no first-named time and no mark of a day gone by for a move", () => {
    expect(diff(marks([exam("2027-01-30", 600, undefined, true)]), [exam("2027-02-01", 600)]).changes).toEqual([]);
    const untimed: Reminded = { kind: "deadline", event: submission("2026-11-30").event, from: "2026-11-30", until: "2026-11-30" };
    expect(diff(marks([untimed]), [submission("2026-11-30")]).changes).toEqual([]);
    expect(diff(marks([exam("2026-02-06", 600)]), [exam("2027-02-06", 600)], TODAY).changes).toEqual([]);
  });

  it("compares no key two dates share, and keeps its mark for a read where it is one again", () => {
    const before = marks([submission("2026-11-30")]);
    const both = diff(before, [submission("2026-11-30"), submission("2026-11-27")]);
    expect(both.changes).toEqual([]);
    expect(both.marks).toEqual(before);
    expect(diff(both.marks, [submission("2026-11-27")]).changes).toHaveLength(1);
  });

  it("forgets the mark of a date no longer reminded (over, ticked, hidden)", () => {
    expect(diff(marks([exam("2027-01-30", 600)]), []).marks).toEqual([]);
  });
});

describe("dateChangesText", () => {
  it("names the moved date by module code and kind, never an ILIAS title or a room", () => {
    const [moved] = diff(marks([submission("2026-11-30")]), [submission("2026-11-23")]).changes;
    if (!moved) throw new Error("no change");
    expect(dateChangesText([moved], TODAY)).toEqual({ title: "Abgabe verschoben", body: "Abgabe 4 in S100: jetzt morgen, 12:00" });
    const exams = diff(marks([exam("2027-01-30", 600)]), [exam("2027-02-01", 600)]).changes;
    expect(dateChangesText(exams, TODAY)).toEqual({ title: "Prüfung verschoben", body: "Klausur B180 Jahresabschluss: jetzt am Mo 01.02., 10:00" });
    const room = diff(marks([exam("2027-01-30", 600, "Raum folgt")]), [exam("2027-01-30", 600, "Kupferbau HS 21")]).changes;
    expect(dateChangesText(room, TODAY)).toEqual({ title: "Prüfungsraum steht fest", body: "Klausur B180 Jahresabschluss: Raum steht fest" });
    expect(JSON.stringify(dateChangesText([...exams, ...room, moved], TODAY))).not.toMatch(/HS 21|geheim|Übungsblatt/);
  });

  it("says a period's new end, a window's new opening, and several changes a line each", () => {
    const period = (from: string, until: string): Reminded => ({ kind: "deadline", event: event({ id: "central:rm", title: "Rückmeldung für das SS 2027", category: "deadline", start: from }), from, until });
    const window = (from: string, until: string): Reminded => ({ kind: "registration", event: event({ id: "central:pa", title: "Prüfungsanmeldung", category: "deadline", start: from }), from, until });
    const changes = diff(marks([period("2027-01-15", "2027-02-15"), window("2026-12-07", "2027-01-18")]), [period("2027-01-15", "2027-02-19"), window("2026-12-09", "2027-01-18")]).changes;
    expect(dateChangesText(changes, TODAY)).toEqual({
      title: "Termine geändert",
      body: "Rückmeldung für das SS 2027: jetzt bis Fr 19.02.\nPrüfungsanmeldung: jetzt ab Mi 09.12.",
    });
  });
});
