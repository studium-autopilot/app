import type { Exam } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { examPath } from "../model/events";
import { examLink, listsExam, type ExamsModel } from "./datesModel";

const exam = (id: string) => ({ event: { id } }) as unknown as Exam;

const model = {
  overview: {
    outsidePeriods: [exam("ilias:zwischentest")],
    periods: [{ exams: [exam("central:b180")] }, { exams: [] }],
  },
  past: [exam("central:s100")],
} as unknown as ExamsModel;

describe("an exam's link opens its row on Prüfungen", () => {
  it("knows the exams Prüfungen lists as rows: Demnächst, a period's card, Vergangen", () => {
    expect(listsExam(model, "ilias:zwischentest")).toBe(true);
    expect(listsExam(model, "central:b180")).toBe(true);
    expect(listsExam(model, "central:s100")).toBe(true);
    // Another cohort's exam, an exam period or a hidden one keeps its page.
    expect(listsExam(model, "central:b110-other")).toBe(false);
  });

  it("leads Heute's link to a listed exam to its row, and to an exam Prüfungen draws no row for to its event page", () => {
    expect(examLink(model, "central:b180")).toEqual({ kind: "row", path: "/pruefungen?pruefung=central%3Ab180" });
    // Past the last exam period, or another cohort's: Prüfungen has no row for it.
    expect(examLink(model, "central:b110-other")).toEqual({ kind: "page", id: "central:b110-other" });
  });

  it("names the exam in the page's link, escaped", () => {
    expect(examPath("central:b180")).toBe("/pruefungen?pruefung=central%3Ab180");
    expect(examPath("ilias:1&2 ?#")).toBe("/pruefungen?pruefung=ilias%3A1%262%20%3F%23");
  });
});
