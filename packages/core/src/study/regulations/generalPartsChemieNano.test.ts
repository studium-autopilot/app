/**
 * The days the Allgemeine Teile of M.Sc. Chemie (2012), B.Sc. Nano-Science (2013) and M.Sc. Nano-Science (2014) give, counted by
 * hand over a weekend and over Easter 2027 (Good Friday 26 March, Easter Monday 29 March).
 */
import { describe, expect, it } from "vitest";
import { bundledCatalog, type ProgrammeId } from "../catalog/registry";
import { retakeDeadline, withdrawalDeadline } from "./examDates";
import { examProcedureOf, studyRulesOf } from "./registry";

const procedure = (id: string) => {
  const found = examProcedureOf(id);
  if (!found) throw new Error(id);
  return found;
};
const CHEMIE = procedure("msc-chemie-po2012");
const NANO_BSC = procedure("bsc-nano-science-po2018");
const NANO_MSC = procedure("msc-nano-science-po2014");
const MONDAY = "2027-02-01";
const AFTER_EASTER = "2027-03-30";

describe("the last day to withdraw", () => {
  it.each([
    // § 25 Abs. 1: one working day before a written exam, three before an oral one.
    ["M.Sc. Chemie", CHEMIE, ["2027-01-29", "2027-01-27"], ["2027-03-25", "2027-03-23"]],
    // § 33 Abs. 1 and 5: one; an oral exam may be imported and then needs more, so it gets no day.
    ["B.Sc. Nano-Science", NANO_BSC, ["2027-01-29", null], ["2027-03-25", null]],
    // § 25 Abs. 1 and 5: two, and the same clause.
    ["M.Sc. Nano-Science", NANO_MSC, ["2027-01-28", null], ["2027-03-24", null]],
  ])("%s: over a weekend and over Easter, written and oral", (_name, rules, weekend, easter) => {
    const days = (exam: string) => [
      withdrawalDeadline(rules, exam, "written"),
      withdrawalDeadline(rules, exam, "oral"),
    ];
    expect(days(MONDAY)).toEqual(weekend);
    expect(days(AFTER_EASTER)).toEqual(easter);
  });
});

it("gives two retakes, the second dated from the failed first one but in the M.Sc. Nano-Science (§ 19 Abs. 2)", () => {
  for (const rules of [CHEMIE, NANO_BSC, NANO_MSC]) {
    expect(rules.retake.maxAttempts, rules.id).toBe(3);
    expect(retakeDeadline(rules, "WS 2026/27"), rules.id).toBe("WS 2027/28");
  }
  expect([CHEMIE, NANO_BSC, NANO_MSC].map((rules) => retakeDeadline(rules, "SS 2027", 2))).toEqual([
    "SS 2028",
    "SS 2028",
    null,
  ]);
});

it.each<[ProgrammeId, number | null, string | null]>([
  ["msc-chemie-po2025", 8, null],
  ["msc-chemie-po2012", null, "2028-10-31"],
  ["bsc-nano-science-po2025", null, null],
  ["bsc-nano-science-po2018", null, "2030-09-30"],
  ["msc-nano-science-po2025", null, null],
  ["msc-nano-science-po2014", null, "2028-09-30"],
])("%s: last semester %s, PO until %s", (id, semester, until) => {
  expect(studyRulesOf(id)?.allExamsBy?.studySemester ?? null).toBe(semester);
  expect(studyRulesOf(id)?.po.until).toBe(until);
  for (const rules of Object.values(bundledCatalog(id).rules)) expect(rules.maxStudySemesters).toBe(semester);
});
