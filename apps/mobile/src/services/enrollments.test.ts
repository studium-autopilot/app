import type { AlmaExamEntry } from "@studium-autopilot/uni";
import { describe, expect, it } from "vitest";
import { examsModel } from "../screens/dates/datesModel";
import type { EnrollmentCheck } from "../state/connections";
import { dateChanges } from "./dateChanges";
import { withEarlier } from "./enrollments";
import { remindedDates } from "./notificationPlan";
import { WS, TODAY, DAY, entry, page, study, days } from "./testing/almaStudy";

describe("the next reading of Alma's page", () => {
  const before = page([entry()]);
  const next = (now: Partial<EnrollmentCheck>, on = "2026-11-10") =>
    withEarlier({ on, state: "entries", semester: WS, ...now }, before);
  const after = (now: Partial<EnrollmentCheck>, on?: string) => days(study({ enrollments: next(now, on) }));

  it("moves an exam with its day, which says so once, and withdraws one it no longer lists", () => {
    const moved = next({ exams: [entry({ dates: ["2027-02-15"] })] });
    expect(moved).not.toHaveProperty("earlier");
    const reminded = (enrollments: EnrollmentCheck) => remindedDates(study({ enrollments }), TODAY);
    const { marks } = dateChanges(null, reminded(before), TODAY);
    const { changes } = dateChanges(marks, reminded(moved), "2026-11-10");
    expect(changes).toMatchObject([{ what: "moved", before: { from: DAY }, item: { from: "2027-02-15" } }]);
    // Of a module's two exams only the one that moved.
    const second = entry({ title: "GEO 14-2 Wissenschaftliches Arbeiten", dates: ["2027-02-24"] });
    const both = dateChanges(null, reminded(page([entry(), second])), TODAY).marks;
    const later = page([entry(), { ...second, dates: ["2027-02-25"] }]);
    expect(dateChanges(both, reminded(later), TODAY).changes.map((c) => c.item.from)).toEqual(["2027-02-25"]);
    expect(after({ exams: [] })).toEqual([]);
    expect(after({ state: "none" })).toEqual([]);
    expect(after({ exams: [entry({ status: "other", statusText: "abgemeldet" })] })).toEqual([]);
  });

  it("keeps an exam a reading says nothing about: an unreadable page, the next semester's, or one after the exam", () => {
    expect(after({ state: "unknown", semester: null })).toEqual([`alma ${DAY}`]);
    expect(after({ state: "none", semester: "SS 2027" })).toEqual([`alma ${DAY}`]);
    expect(after({ state: "none", semester: "WS 2027/28" })).toEqual([]);
    const gone = study({ enrollments: next({ state: "none" }, "2027-02-20") });
    expect(examsModel(gone, "2027-02-20").past.map((e) => e.date)).toEqual([DAY]);
    const later = withEarlier(page([], { on: "2027-02-21" }), next({ state: "none" }, "2027-02-20"));
    expect(later.earlier).toHaveLength(1);
  });

  it("replaces an exam it lists anew on a page of another semester or of none, and keeps the others", () => {
    const april = page([entry({ dates: ["2027-04-06"] })]);
    const read = (semester: EnrollmentCheck["semester"], exams: AlmaExamEntry[]) => {
      const check = withEarlier(page(exams, { on: "2027-04-02", semester }), april);
      return { check, days: days(study({ enrollments: check }), "2027-04-02") };
    };
    for (const semester of [null, "SS 2027"] as const) {
      expect(read(semester, [entry({ dates: ["2027-04-09"] })]).days, String(semester)).toEqual(["alma 2027-04-09"]);
      const refused = entry({ status: "other", statusText: "abgemeldet", dates: ["2027-04-06"] });
      expect(read(semester, [refused]).days, String(semester)).toEqual([]);
      // Another semester's exam of the same title is a retake, not this one.
      const retake = entry({ semester: "SS 2027", dates: ["2027-07-20"] });
      expect(read(semester, [retake]).days, String(semester)).toEqual(["alma 2027-04-06", "alma 2027-07-20"]);
      expect(read(semester, []).days, String(semester)).toEqual(["alma 2027-04-06"]);
    }
    // Neither the page nor the row names a semester: the same day stays dated, another one is no longer sure.
    const unnamed = read(null, [entry({ semester: null, dates: ["2027-04-06"] })]);
    expect(unnamed.days).toEqual(["alma 2027-04-06"]);
    expect(read(null, [entry({ semester: null, dates: ["2027-04-09"] })]).days).toEqual([]);
    // Read day after day, the earlier pages don't pile up.
    const same = [entry({ semester: null, dates: ["2027-04-06"] })];
    const again = withEarlier(page(same, { on: "2027-04-03", semester: null }), unnamed.check);
    expect(again.earlier).toEqual([{ on: april.on, semester: WS, exams: april.exams }]);
  });
});
