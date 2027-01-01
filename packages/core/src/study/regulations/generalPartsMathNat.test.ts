/**
 * The days three Allgemeine Teile of the Mathematisch-Naturwissenschaftliche Fakultät give: M.Sc. Kognitionswissenschaft (2012),
 * M.Sc. Mathematik and Mathematical Physics (2019) and M.Sc. Astro and Particle Physics (2017), counted by hand over a weekend
 * and over Easter 2027 (Good Friday 26 March, Easter Monday 29 March).
 */
import { describe, expect, it } from "vitest";
import { bundledCatalog } from "../catalog/registry";
import type { ProgrammeId } from "../catalog/registry";
import { certificateDeadline, retakeDeadline, withdrawalDeadline } from "./examDates";
import { examProcedureOf, studyRulesOf } from "./registry";

const procedure = (id: string) => {
  const found = examProcedureOf(id);
  if (!found) throw new Error(id);
  return found;
};
const KOGNI = procedure("msc-kognitionswissenschaft-po2018");
const MATHS = procedure("msc-mathematik-po2019");
const ASTRO = procedure("msc-astro-and-particle-physics-po2017");
const MONDAY = "2027-02-01";
const AFTER_EASTER = "2027-03-30";

describe("the last day to withdraw", () => {
  it.each([
    // § 25 Abs. 1 and 5: one working day before a written exam; an oral one may be imported and then needs more, so it gets no day.
    ["Kognitionswissenschaft", KOGNI, ["2027-01-29", null], ["2027-03-25", null]],
    // § 22 Abs. 2: one and six.
    ["Mathematik", MATHS, ["2027-01-29", "2027-01-22"], ["2027-03-25", "2027-03-18"]],
    // § 25 Abs. 1: one for both.
    ["Astro and Particle Physics", ASTRO, ["2027-01-29", "2027-01-29"], ["2027-03-25", "2027-03-25"]],
  ])("%s: over a weekend and over Easter, written and oral", (_name, rules, weekend, easter) => {
    expect([withdrawalDeadline(rules, MONDAY, "written"), withdrawalDeadline(rules, MONDAY, "oral")]).toEqual(weekend);
    expect([
      withdrawalDeadline(rules, AFTER_EASTER, "written"),
      withdrawalDeadline(rules, AFTER_EASTER, "oral"),
    ]).toEqual(easter);
  });
});

describe("after an exam", () => {
  it("names a day for the certificate only where the department does: Kognitionswissenschaft, three working days", () => {
    expect(certificateDeadline(KOGNI, "2027-02-04")).toBe("2027-02-09");
    expect(certificateDeadline(MATHS, "2027-02-04")).toBeNull();
    expect(certificateDeadline(ASTRO, "2027-02-04")).toBeNull();
  });

  it("gives two retakes and the latest semester of the first", () => {
    for (const rules of [KOGNI, MATHS, ASTRO]) {
      expect(rules.retake.maxAttempts, rules.id).toBe(3);
      expect(retakeDeadline(rules, "WS 2026/27"), rules.id).toBe("WS 2027/28");
    }
  });

  it("dates the second retake from the failed first one only in Kognitionswissenschaft (AT 2012 § 19)", () => {
    expect(retakeDeadline(KOGNI, "SS 2027", 2)).toBe("SS 2028");
    // Counted from the first failure: four semesters in Mathematik (§ 26 Abs. 2), two in Astro and Particle Physics (§ 19).
    expect([retakeDeadline(MATHS, "SS 2027", 2), retakeDeadline(ASTRO, "SS 2027", 2)]).toEqual([null, null]);
    expect(MATHS.retake.withinSemesters).toEqual([2, 4]);
    expect(ASTRO.retake.withinSemesters).toEqual([2, 2]);
  });
});

describe("the end of the studies and of a PO", () => {
  it.each<[ProgrammeId, number | null, string | null]>([
    ["bsc-mathematik-po2026", 12, null],
    ["bsc-mathematik-po2020", 12, "2032-03-31"],
    ["msc-mathematik-po2026", 10, null],
    ["msc-mathematik-po2019", 10, "2030-09-30"],
    ["msc-mathematical-physics-po2026", 10, null],
    ["msc-mathematical-physics-po2019", 10, "2030-09-30"],
    ["msc-astro-and-particle-physics-po2025", 8, null],
    ["msc-astro-and-particle-physics-po2017", null, "2029-09-30"],
    ["msc-kognitionswissenschaft-po2022", 8, null],
    ["msc-kognitionswissenschaft-po2018", null, "2028-03-31"],
    ["bsc-medizininformatik-po2021", 10, null],
    ["msc-medizininformatik-po2021", 7, null],
    ["msc-medieninformatik-po2021", 7, null],
    ["nf-informatik-po2021", 10, null],
  ])("%s: last semester %s, PO until %s", (id, semester, until) => {
    expect(studyRulesOf(id)?.allExamsBy?.studySemester ?? null).toBe(semester);
    expect(studyRulesOf(id)?.po.until).toBe(until);
    for (const rules of Object.values(bundledCatalog(id).rules)) expect(rules.maxStudySemesters).toBe(semester);
  });
});
