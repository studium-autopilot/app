import { describe, expect, it } from "vitest";
import { bundledCatalog } from "../study/catalog/registry";
import { iliasDeadlineEvents, isPeerFeedback, submissionNumber, type IliasDeadline } from "./iliasDeadlines";
import { lockScreenTitle } from "./lockScreen";

const dl = (title: string, date: string, minute = 1435, extra: Partial<IliasDeadline> = {}): IliasDeadline => ({
  ref: "9001",
  kind: "submission",
  title,
  date,
  minute,
  url: "https://ovidius.uni-tuebingen.de/goto.php/exc/9001",
  cancelled: false,
  ...extra,
});
const ids = (list: IliasDeadline[]) => iliasDeadlineEvents(list).map((e) => e.id);

describe("iliasDeadlineEvents", () => {
  it("strips passwords, keeps stable keys when older items leave, disambiguates same-day times, and hides ILIAS titles on lock screen", () => {
    const [ev] = iliasDeadlineEvents([dl("Hausaufgabe 2 – Passwort: Fuchs77", "2026-11-06", 720)], {
      moduleCodeOf: () => "B110",
    });
    expect(ev).toMatchObject({ title: "Hausaufgabe 2", moduleCode: "B110", start: "2026-11-06", startMinute: 720 });
    expect(JSON.stringify(ev)).not.toContain("Fuchs77");
    expect(lockScreenTitle(ev!)).toBeNull();
    expect(lockScreenTitle({ ...ev!, source: "central", title: "Klausur B110" })).toBe("Klausur B110");

    const weeks = ["2026-10-20", "2026-11-03", "2026-12-01"].map((d) => dl("Hausaufgabe", d));
    expect(ids(weeks.slice(1))).toEqual(ids(weeks).slice(1));
    expect(ids([dl("Blatt 3 (Passwort: Igel42)", "2026-11-03")])).toEqual(ids([dl("Blatt 3", "2026-11-03")]));
    const sameDay = ids([
      dl("Kurzaufgabe", "2026-11-03", 720),
      dl("Kurzaufgabe", "2026-11-03", 1435),
      dl("Kurzaufgabe", "2026-11-03", 1435),
    ]);
    expect(sameDay).toHaveLength(2);
  });

  it("names an exercise's module by the crawl first, then by the student's catalog in its title, then by a distinctive code", () => {
    const chemie = bundledCatalog("bsc-chemie-po2025");
    const codes = (list: IliasDeadline[], options: Parameters<typeof iliasDeadlineEvents>[1]) =>
      iliasDeadlineEvents(list, options).map((e) => e.moduleCode ?? null);
    const list = [
      dl("Übungsblatt 3 OC1", "2026-11-03", 1435, { ref: "1" }),
      dl("Blatt 4 (Abgabe Raum C102), AC1", "2026-11-04", 1435, { ref: "2" }),
      dl("Hausaufgabe B110", "2026-11-05", 1435, { ref: "3" }),
      dl("Protokoll", "2026-11-06", 1435, { ref: "4" }),
    ];
    expect(codes(list, { catalog: chemie })).toEqual(["OC1", "AC1", "B110", null]);
    expect(
      codes(list, { catalog: chemie, moduleCodeOf: (ref) => (ref === "1" || ref === "4" ? "PC1" : null) }),
    ).toEqual(["PC1", "AC1", "B110", "PC1"]);
    // Without the catalog only the distinctive code counts, as before: a room in a WiWi code's form too, which only the catalog
    // tells apart from the student's module.
    expect(codes(list, {})).toEqual([null, "C102", "B110", null]);
    const pir = bundledCatalog("ma-peace-research-and-international-relations-po2024");
    expect(codes([dl("M13 Response Paper", "2026-11-07")], { catalog: pir })).toEqual(["PIR-M13"]);
  });

  it("identifies peer-feedback deadlines and extracts submission numbers", () => {
    const events = iliasDeadlineEvents([
      dl("Abgabe Übungsblatt 4", "2026-11-18", 720),
      dl("Abgabe Übungsblatt 4", "2026-11-25", 720, { kind: "feedback" }),
    ]);
    expect(events.map((e) => isPeerFeedback(e))).toEqual([false, true]);
    expect(isPeerFeedback({ ...events[1]!, source: "own" })).toBe(false);
    expect([
      submissionNumber("Übungsblatt 3"),
      submissionNumber("Problem Sheet #5"),
      submissionNumber("Essay"),
      submissionNumber("Blatt 31"),
    ]).toEqual([3, 5, null, null]);
  });
});
