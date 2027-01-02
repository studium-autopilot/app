/**
 * The days the Allgemeine Teile of Molekulare Medizin (2017), Pharmaceutical Sciences and Technologies (2013) and B.Sc.
 * Hebammenwissenschaft (2024, 2020) give, counted by hand over a weekend and over Easter 2027 (Good Friday 26 March, Easter Monday
 * 29 March).
 */
import { describe, expect, it } from "vitest";
import { bundledCatalog, type ProgrammeId } from "../catalog/registry";
import { certificateDeadline, retakeDeadline, withdrawalDeadline } from "./examDates";
import { examProcedureOf, studyRulesOf } from "./registry";

const procedure = (id: ProgrammeId) => {
  const found = examProcedureOf(id);
  if (!found) throw new Error(id);
  return found;
};
const MONDAY = "2027-02-01";
const AFTER_EASTER = "2027-03-30";

describe("the last day to withdraw, written and oral", () => {
  it.each<[ProgrammeId, [string, string], [string, string]]>([
    // Five working days before either exam (§ 27 Abs. 1, § 25 Abs. 1).
    ["bsc-molekulare-medizin-po2017", ["2027-01-25", "2027-01-25"], ["2027-03-19", "2027-03-19"]],
    ["msc-molekulare-medizin-po2017", ["2027-01-25", "2027-01-25"], ["2027-03-19", "2027-03-19"]],
    // One before a written exam, three before an oral one (§ 25 Abs. 1).
    ["msc-pharmaceutical-sciences-and-technologies-po2013", ["2027-01-29", "2027-01-27"], ["2027-03-25", "2027-03-23"]],
    // One before either (§ 23 Abs. 1).
    ["bsc-hebammenwissenschaft-po2024", ["2027-01-29", "2027-01-29"], ["2027-03-25", "2027-03-25"]],
    // One before a written exam, the sixth before an oral one (§ 23 Abs. 1).
    ["bsc-hebammenwissenschaft-po2020", ["2027-01-29", "2027-01-22"], ["2027-03-25", "2027-03-18"]],
  ])("%s, over a weekend and over Easter", (id, weekend, easter) => {
    const days = (exam: string) => [
      withdrawalDeadline(procedure(id), exam, "written"),
      withdrawalDeadline(procedure(id), exam, "oral"),
    ];
    expect(days(MONDAY)).toEqual(weekend);
    expect(days(AFTER_EASTER)).toEqual(easter);
  });
});

it("asks for the certificate within three working days in Pharmaceutical Sciences only", () => {
  // An exam on Thursday, 25 March 2027: Tuesday, Wednesday and Thursday after Easter.
  expect(certificateDeadline(procedure("msc-pharmaceutical-sciences-and-technologies-po2013"), "2027-03-25")).toBe(
    "2027-04-01",
  );
  for (const id of ["bsc-molekulare-medizin-po2017", "bsc-hebammenwissenschaft-po2024"] as const)
    expect(certificateDeadline(procedure(id), "2027-03-25"), id).toBeNull();
});

it("dates the retakes where one rule holds for every exam, the second only where it counts from the first retake", () => {
  const dates = (id: ProgrammeId) => [1, 2, 3].map((attempt) => retakeDeadline(procedure(id), "WS 2026/27", attempt));
  expect(dates("bsc-molekulare-medizin-po2017")).toEqual(["WS 2027/28", null, null]);
  expect(dates("msc-molekulare-medizin-po2017")).toEqual(["WS 2027/28", null, null]);
  expect(dates("msc-pharmaceutical-sciences-and-technologies-po2013")).toEqual(["WS 2027/28", "WS 2027/28", null]);
});

it("gives no retake in Hebammenwissenschaft a date, since the state exam's parts repeat once and the others twice", () => {
  for (const id of ["bsc-hebammenwissenschaft-po2024", "bsc-hebammenwissenschaft-po2020"] as const) {
    expect(retakeDeadline(procedure(id), "WS 2026/27"), id).toBeNull();
    expect(procedure(id).retake.wording, id).toContain("staatlichen Prüfung (Module 6.1 und 7.1) nur einmal");
  }
});

it.each<[ProgrammeId, number | null, string | null]>([
  ["bsc-molekulare-medizin-po2023", 12, null],
  ["bsc-molekulare-medizin-po2017", null, "2030-09-30"],
  ["msc-molekulare-medizin-po2017", null, null],
  ["msc-pharmaceutical-sciences-and-technologies-po2013", 7, null],
  ["msc-biomedical-technologies-po2024", 8, null],
  ["msc-cellular-and-molecular-neuroscience-po2023", 10, null],
  ["msc-computational-neuroscience-po2023", 10, null],
  ["msc-neural-and-behavioural-sciences-po2023", 10, null],
  ["msc-neurobiology-po2024", 8, null],
  ["bsc-hebammenwissenschaft-po2024", 10, null],
  ["bsc-hebammenwissenschaft-po2020", 10, "2028-09-30"],
  ["msc-hebammenwissenschaft-und-frauengesundheit-po2022", 7, null],
])("%s: last semester %s, PO until %s", (id, semester, until) => {
  expect(studyRulesOf(id)?.allExamsBy?.studySemester ?? null).toBe(semester);
  expect(studyRulesOf(id)?.po.until).toBe(until);
  for (const rules of Object.values(bundledCatalog(id).rules)) expect(rules.maxStudySemesters).toBe(semester);
});
