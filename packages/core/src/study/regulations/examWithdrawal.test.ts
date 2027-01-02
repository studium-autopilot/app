import { describe, expect, it } from "vitest";
import type { StudyEvent } from "../../events/types";
import { bundledCatalog } from "../catalog/registry";
import { examFormsOf, examWithdrawal, namesExam } from "./examDates";
import { GENERAL_PARTS } from "./generalParts";
import { moduleProcedureOf } from "./partRules";
import type { ExamProcedure } from "./types";

const part = (id: string) => GENERAL_PARTS.find((p) => p.id === id) as ExamProcedure;
const brpo = part("brpo2021");

describe("the last day to withdraw from an exam that may be written or oral", () => {
  it("counts the earlier last day where an exam may be written or oral, and none where the rules leave one of them open", () => {
    const catalog = bundledCatalog("bsc-medieninformatik-po2021");
    const both = "Klausur oder mündliche Prüfung";
    const withdrawal = (assessment: string, rule: ExamProcedure = brpo, patch: Partial<StudyEvent> = {}) => {
      const [module] = catalog.modules;
      const only = { ...catalog, modules: [{ ...module!, code: "X1", assessment }] };
      return examWithdrawal(rule, { source: "own", start: "2027-02-10", moduleCode: "X1", ...patch }, only);
    };
    const earlier = { day: "2027-02-02", onlyIf: "oral", later: "2027-02-09" };
    for (const text of [
      both,
      "Klausur (mündliche Prüfung bei geringer Teilnehmeranzahl)",
      "Lecture: Written exam, or oral examination, or assignments",
      "Oral/written depending on number of students",
      // Two parts: nothing says which one the date is for.
      "Klausur (60 %) und mündliche Prüfung (40 %), jede muss bestanden werden",
    ])
      expect(withdrawal(text), text).toEqual(earlier);
    for (const text of [
      "Klausur",
      "Klausur (60 Min.); Oral Communication I unbenotet",
      "Klausur und mündlicher Vortrag",
    ])
      expect(withdrawal(text), text).toEqual({ day: "2027-02-09" });
    expect(withdrawal("Mündliche Prüfung")).toEqual({ day: "2027-02-02" });

    // The exam plan's exams are written; the chairs', which it gives no time, may be either.
    expect(withdrawal(both, brpo, { source: "central", startMinute: 600 })).toEqual({ day: "2027-02-09" });
    expect(withdrawal(both, brpo, { source: "central" })).toEqual(earlier);
    const alma = { entry: "", on: "2027-01-18", day: "2027-02-10", form: "Mündliche Prüfung" };
    expect(withdrawal(both, brpo, { source: "central", startMinute: 600, alma })).toEqual({ day: "2027-02-02" });

    const rule = (days: Partial<ExamProcedure["withdrawal"]>) => ({
      ...brpo,
      withdrawal: { ...brpo.withdrawal, ...days },
    });
    expect(withdrawal(both, part("ew-ba2012"))).toEqual({ day: "2027-02-01" });
    expect(withdrawal(both, rule({ writtenWorkingDays: 12, oralWorkingDays: 4 }))).toMatchObject({ onlyIf: "written" });
    for (const open of [rule({ oralWorkingDays: null }), rule({ unconfirmed: true })])
      expect(withdrawal(both, open)).toBeNull();
    // Only the oral day is in doubt: the written one alone would read as if it held for both.
    expect(withdrawal(both, part("med2018-zith"))).toBeNull();
    expect(withdrawal("Klausur", part("med2018-zith"))).toEqual({ day: "2027-02-09" });
  });

  it.each([
    ["med-informatik-po2021", ["INFL21"]],
    ["med-latein-po2018", ["LAT-ME-1"]],
    ["med-nwt-po2018", ["MNWT13"]],
    ["med-nwt-po2025", ["MNWT03"]],
    ["med-bildungswissenschaften-po2018", ["BWS-ME 1", "BWS-ME 2", "BWS-ME 5"]],
    ["bsc-sportwissenschaft-gesundheitsfoerderung-po2026", ["SPW-BS-1", "SPW-BS-2", "SPW-BS-3", "SPW-BS-4"]],
    ["bsc-sportwissenschaft-sportmanagement-po2026", ["B321"]],
  ])("counts the earlier last day in %s for %j, registered in Alma without a form", (id, codes) => {
    const catalog = bundledCatalog(id);
    const alma = { entry: "", on: "2027-01-18", day: "2027-02-10" };
    for (const moduleCode of codes)
      expect(
        examWithdrawal(
          moduleProcedureOf(catalog, moduleCode)!,
          { source: "alma", start: alma.day, moduleCode, alma },
          catalog,
        ),
        moduleCode,
      ).toEqual({ day: "2027-02-02", onlyIf: "oral", later: "2027-02-09" });
  });

  it("takes the plan's exam for the written one only on the day Alma names too", () => {
    const catalog = bundledCatalog("bsc-sportwissenschaft-sportmanagement-po2026");
    const planned = (day: string, form?: string) => {
      const alma = { entry: "", on: "2027-01-18", day, ...(form === undefined ? {} : { form }) };
      const event = { source: "central", start: "2027-02-01", startMinute: 480, moduleCode: "B321", alma } as const;
      return examWithdrawal(moduleProcedureOf(catalog, "B321")!, event, catalog);
    };
    expect(planned("2027-02-01")).toEqual({ day: "2027-01-29" });
    expect(planned("2027-02-03")).toEqual({ day: "2027-01-26", onlyIf: "oral", later: "2027-01-29" });
    expect(planned("2027-02-03", "Klausur")).toEqual({ day: "2027-01-29" });
  });

  it("counts an exam that is only oral from the earlier day where the plan and Alma name two", () => {
    const catalog = bundledCatalog("msc-management-and-economics-po2023");
    const alma = { entry: "", on: "2027-01-18", day: "2027-02-18" };
    const event = { source: "central", start: "2027-02-10", startMinute: 480, moduleCode: "S413", alma } as const;
    expect(examWithdrawal(brpo, event, catalog)).toEqual({ day: "2027-02-02" });
  });

  it("gives an exam whose form nobody names the earlier last day with its condition", () => {
    const catalog = bundledCatalog("bsc-medieninformatik-po2021");
    const own = { source: "own", start: "2027-02-10" } as const;
    const alma = { entry: "", on: "2027-01-18", day: own.start };
    const earlier = { day: "2027-02-02", onlyIf: "oral", later: "2027-02-09" };
    expect(examWithdrawal(brpo, { ...own, moduleCode: "NOT-IN-CATALOG" }, catalog)).toEqual(earlier);
    expect(examWithdrawal(brpo, { ...own, alma: { ...alma, form: "Modulprüfung" } }, catalog)).toEqual(earlier);
    expect(examWithdrawal(brpo, { ...own, alma: { ...alma, form: "Klausur" } }, catalog)).toEqual({
      day: "2027-02-09",
    });
  });

  it("reads the short forms of an exam's form like the words", () => {
    const catalog = bundledCatalog("bsc-medieninformatik-po2021");
    const forms = (form: string) => {
      const alma = { entry: "", on: "2027-01-18", day: "2027-02-10", form };
      return examFormsOf({ source: "alma", start: alma.day, alma }, catalog).join(" or ");
    };
    for (const both of [
      "Klausur oder mündl. Prüfung",
      "Klausur/mdl.",
      "schriftl. oder mündl. Prüfung",
      "mündl./schriftl.",
      "Klausur oder münd. Prüfung",
      "written or oral",
    ])
      expect(forms(both), both).toBe("written or oral");
    for (const oral of ["mündl. Prüfung", "Mündl.Prüfung", "mdl. Prüfung", "oral"])
      expect(forms(oral), oral).toBe("oral");
    for (const written of ["schriftl. Prüfung", "schriftl.", "schr. Prüfung", "written", "Klausur und mündl. Vortrag"])
      expect(forms(written), written).toBe("written");
    for (const other of ["schriftl. Ausarbeitung", "Hausarbeit oder mündl. Prüfung"])
      expect(forms(other), other).toBe("other");
    expect(namesExam("Hausarbeit oder mündl. Prüfung")).toBe(true);
  });
});
