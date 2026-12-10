import { describe, expect, it } from "vitest";
import { iliasDeadlineEvents, isPeerFeedback, submissionNumber, type IliasDeadline } from "./iliasDeadlines";
import { lockScreenTitle } from "./lockScreen";

const dl = (title: string, date: string, minute = 1435, extra: Partial<IliasDeadline> = {}): IliasDeadline => ({
  ref: "9001", kind: "submission", title, date, minute, url: "https://ovidius.uni-tuebingen.de/goto.php/exc/9001", cancelled: false, ...extra,
});
const ids = (list: IliasDeadline[]) => iliasDeadlineEvents(list).map((e) => e.id);

describe("iliasDeadlineEvents", () => {
  it("strips passwords, keeps stable keys when older items leave, disambiguates same-day times, and hides ILIAS titles on lock screen", () => {
    const [ev] = iliasDeadlineEvents([dl("Hausaufgabe 2 – Passwort: Fuchs77", "2026-11-06", 720)], { moduleCodeOf: () => "B110" });
    expect(ev).toMatchObject({ title: "Hausaufgabe 2", moduleCode: "B110", start: "2026-11-06", startMinute: 720 });
    expect(JSON.stringify(ev)).not.toContain("Fuchs77");
    expect(lockScreenTitle(ev!)).toBeNull();
    expect(lockScreenTitle({ ...ev!, source: "central", title: "Klausur B110" })).toBe("Klausur B110");

    const weeks = ["2026-10-20", "2026-11-03", "2026-12-01"].map((d) => dl("Hausaufgabe", d));
    expect(ids(weeks.slice(1))).toEqual(ids(weeks).slice(1));
    expect(ids([dl("Blatt 3 (Passwort: Igel42)", "2026-11-03")])).toEqual(ids([dl("Blatt 3", "2026-11-03")]));
    const sameDay = ids([dl("Kurzaufgabe", "2026-11-03", 720), dl("Kurzaufgabe", "2026-11-03", 1435), dl("Kurzaufgabe", "2026-11-03", 1435)]);
    expect(sameDay).toHaveLength(2);
  });

  it("identifies peer-feedback deadlines and extracts submission numbers", () => {
    const events = iliasDeadlineEvents([dl("Abgabe Übungsblatt 4", "2026-11-18", 720), dl("Abgabe Übungsblatt 4", "2026-11-25", 720, { kind: "feedback" })]);
    expect(events.map((e) => isPeerFeedback(e))).toEqual([false, true]);
    expect(isPeerFeedback({ ...events[1]!, source: "own" })).toBe(false);
    expect([submissionNumber("Übungsblatt 3"), submissionNumber("Problem Sheet #5"), submissionNumber("Essay"), submissionNumber("Blatt 31")]).toEqual([3, 5, null, null]);
  });
});
