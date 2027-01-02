import { describe, expect, it } from "vitest";
import type { PlanTotals } from "../learning/todayModel";
import { learnTile, noDeadline, noExam, NOT_LOADED } from "./emptyTiles";
import { noticeRows } from "./notices";

const loaded = { dates: false, central: false, timetable: false, ilias: false, login: true };
const plan = { today: [], done: [], spent: 0, minutes: 120 } as unknown as PlanTotals;

describe("Heute's empty tiles", () => {
  it('say "keine" only for loaded data', () => {
    expect(noDeadline(loaded)).toEqual({ value: "keine", sub: "in den nächsten Wochen" });
    expect(noDeadline({ ...loaded, dates: true })).toEqual({ value: NOT_LOADED });
    expect(noExam(loaded, "toFollow")).toEqual({ value: "Termin folgt" });
    expect(noExam({ central: true }, "toFollow")).toEqual({ value: NOT_LOADED });
    expect(learnTile(plan, 0, { central: true })).toEqual({ value: NOT_LOADED });
    expect(learnTile(plan, 0, loaded).value).toBe("nichts eingeplant");
  });

  it("ask where the student stands while the Lernplan knows nothing of them, but not over what is there", () => {
    expect(learnTile(plan, 0, loaded, true)).toEqual({ value: "einrichten", sub: "Wo stehst du?" });
    expect(learnTile(plan, 13, loaded, true).value).toBe("13 Karten");
    expect(learnTile(plan, 0, { central: true }, true)).toEqual({ value: NOT_LOADED });
  });

  it("keep what the student has without the central data", () => {
    expect(learnTile(plan, 13, { central: true }).value).toBe("13 Karten");
  });

  it("say that ILIAS's deadlines are missing without the login", () => {
    expect(noDeadline({ ...loaded, login: false })).toEqual({ value: "keine", sub: "ohne Abgaben aus ILIAS" });
  });

  it("promise no exam date to a semester without one, and say what to do while no module is planned", () => {
    expect(noExam(loaded, "withoutDate")).toEqual({ value: "keine", sub: "Module ohne Termin" });
    expect(noExam({ central: true }, "withoutDate")).toEqual({ value: NOT_LOADED });
    expect(noExam({ central: true }, "unplanned")).toEqual({ value: "keine", sub: "Module unter Studium wählen" });
    expect(noExam(loaded, "done")).toEqual({ value: "keine" });
  });
});

describe("noticeRows", () => {
  const rows = (missing: typeof loaded, always = true) =>
    noticeRows({ groups: [], ilias: 0, newDocuments: 0, today: "2026-11-16", always, missing }).map((row) => [
      row.title,
      row.meta,
    ]);

  it("has no zero rows but beside the week", () => {
    expect(rows(loaded, false)).toEqual([]);
    expect(rows(loaded)).toEqual([
      ["Keine Änderungen", "Stundenplan und ILIAS"],
      ["Keine neuen Unterlagen", undefined],
    ]);
  });

  it('never says "Keine" for what was never loaded or can\'t come', () => {
    expect(rows({ ...loaded, timetable: true, ilias: true })).toEqual([
      ["Änderungen", "noch nicht geladen"],
      ["Neue Unterlagen", "noch nicht geladen"],
    ]);
    expect(rows({ ...loaded, login: false })).toEqual([
      ["Keine Änderungen", "im Stundenplan"],
      ["Neue Unterlagen", "nur mit Uni-Login"],
    ]);
  });
});
