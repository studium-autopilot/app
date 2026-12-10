import { describe, expect, it } from "vitest";
import { iliasDeadlineEvents, isPeerFeedback, submissionNumber, type IliasDeadline } from "./iliasDeadlines";
import { lockScreenTitle } from "./lockScreen";

const deadline = (title: string, date: string, minute = 1435, extra: Partial<IliasDeadline> = {}): IliasDeadline => ({
  ref: "9001",
  kind: "submission",
  title,
  date,
  minute,
  url: "https://ovidius.uni-tuebingen.de/goto.php/exc/9001",
  cancelled: false,
  ...extra,
});
const ids = (deadlines: IliasDeadline[]) => iliasDeadlineEvents(deadlines).map((e) => e.id);

describe("iliasDeadlineEvents", () => {
  it("keep a cancelled deadline as cancelled and one of an unknown kind under its title", () => {
    const events = iliasDeadlineEvents([
      deadline("Blatt 2", "2026-11-03", 1435, { cancelled: true }),
      deadline("Blatt 5 (Abgabe bis)", "2026-11-13", 720, { kind: "other" }),
    ]);
    expect(events.map((e) => [e.title, e.cancelled])).toEqual([["Blatt 2", true], ["Blatt 5 (Abgabe bis)", false]]);
  });

  it("turns a deadline into an event without the password", () => {
    const [event] = iliasDeadlineEvents([deadline("Hausaufgabe 2 – Passwort: Fuchs77", "2026-11-06", 720)], { moduleCodeOf: () => "B110" });
    expect(event).toEqual({
      id: expect.stringMatching(/^ilias:exc\/9001\/submission\/[0-9a-f]{8}\/2026-11-06$/),
      source: "ilias",
      title: "Hausaufgabe 2",
      category: "deadline",
      start: "2026-11-06",
      startMinute: 720,
      moduleCode: "B110",
      optional: false,
      estimated: false,
      resit: false,
      interimTest: false,
      sourceUrl: "https://ovidius.uni-tuebingen.de/goto.php/exc/9001",
      cancelled: false,
    });
    expect(JSON.stringify(event)).not.toContain("Fuchs77");
  });

  it("falls back to a module code in the title", () => {
    expect(iliasDeadlineEvents([deadline("Essay S100", "2026-11-05")])[0]?.moduleCode).toBe("S100");
  });

  // Bug #1 of the plugin: keys were numbered in feed order, so when the oldest "Hausaufgabe" left the feed every tick moved a week.
  it("keeps every key when older deadlines leave the feed", () => {
    const weeks = ["2026-10-20", "2026-10-27", "2026-11-03", "2026-12-01"].map((date) => deadline("Hausaufgabe", date));
    const before = ids(weeks);
    const after = ids(weeks.slice(1));
    expect(after).toEqual(before.slice(1));
    expect(new Set(before).size).toBe(4);
    expect(before[2]).toMatch(/\/2026-11-03$/);
  });

  it("keeps the key of a single deadline when a second one with the same title appears", () => {
    const first = ids([deadline("Hausaufgabe", "2026-11-03")]);
    expect(ids([deadline("Hausaufgabe", "2026-11-03"), deadline("Hausaufgabe", "2026-12-01")])[0]).toBe(first[0]);
  });

  it("tells apart two deadlines of one assignment on the same day by their time, and merges exact repeats", () => {
    const keys = ids([deadline("Kurzaufgabe", "2026-11-03", 720), deadline("Kurzaufgabe", "2026-11-03", 1435), deadline("Kurzaufgabe", "2026-11-03", 1435)]);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toMatch(/\/2026-11-03T1200$/);
    expect(keys[1]).toMatch(/\/2026-11-03T2355$/);
  });

  it("keys differ by exercise, kind and title, and not by the password in a title", () => {
    const keys = ids([
      deadline("Blatt 3", "2026-11-03"),
      deadline("Blatt 3", "2026-11-03", 1435, { kind: "feedback" }),
      deadline("Blatt 3", "2026-11-03", 1435, { ref: "9002" }),
      deadline("Blatt 4", "2026-11-03"),
    ]);
    expect(new Set(keys).size).toBe(4);
    expect(ids([deadline("Blatt 3 (Passwort: Igel42)", "2026-11-03")])).toEqual(ids([deadline("Blatt 3", "2026-11-03")]));
  });

  it("never offers an ILIAS title to the lock screen", () => {
    const [event] = iliasDeadlineEvents([deadline("Übungsblatt 3: Kostenrechnung", "2026-11-03")]);
    if (!event) throw new Error("no event");
    expect(lockScreenTitle(event)).toBeNull();
    expect(lockScreenTitle({ ...event, source: "central", title: "Klausur B110" })).toBe("Klausur B110");
  });
});

describe("isPeerFeedback", () => {
  it("tells the peer-feedback deadline from the submission of the same assignment by the key's kind", () => {
    const events = iliasDeadlineEvents([
      deadline("Abgabe Übungsblatt 4", "2026-11-18", 720),
      deadline("Abgabe Übungsblatt 4", "2026-11-25", 720, { kind: "feedback" }),
      deadline("Blatt 5", "2026-11-27", 720, { kind: "other" }),
    ]);
    expect(events.map((e) => [e.title, isPeerFeedback(e)])).toEqual([
      ["Abgabe Übungsblatt 4", false],
      ["Abgabe Übungsblatt 4", true],
      ["Blatt 5", false],
    ]);
  });

  it("takes only ILIAS deadlines", () => {
    const [feedback] = iliasDeadlineEvents([deadline("Essay", "2026-11-25", 720, { kind: "feedback" })]);
    if (!feedback) throw new Error("no event");
    expect(isPeerFeedback({ ...feedback, source: "own" })).toBe(false);
  });
});

describe("submissionNumber", () => {
  it.each([
    ["Übungsblatt 3", 3],
    ["Blatt 03", 3],
    ["Aufgabe 2", 2],
    ["Assignment 4", 4],
    ["3. Übungsblatt", 3],
    ["Hausaufgabe Nr. 7", 7],
    ["Problem Sheet #5", 5],
    ["Essay", null],
    ["Blatt 31", null],
    ["Blatt 0", null],
  ])("%s → %s", (title, number) => {
    expect(submissionNumber(title)).toBe(number);
  });
});
