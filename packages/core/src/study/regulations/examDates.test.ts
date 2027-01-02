import { describe, expect, it } from "vitest";
import type { StudyEvent } from "../../events/types";
import { bundledCatalog, PROGRAMMES } from "../catalog/registry";
import {
  certificateDeadline,
  examForm,
  examFormsOf,
  examWithdrawal,
  mayHaveExamDate,
  namesExam,
  retakeDeadline,
  withdrawalDeadline,
} from "./examDates";
import { GENERAL_PARTS } from "./generalParts";
import { examProcedureOf } from "./registry";
import type { ExamProcedure } from "./types";

const part = (id: string) => GENERAL_PARTS.find((p) => p.id === id) as ExamProcedure;
const brpo = part("brpo2021");

describe("exam dates", () => {
  it("expects no exam date only where the wording names other forms alone, and in doubt expects one", () => {
    for (const none of [
      "Hausarbeit",
      "Portfolioprüfung (Seminar)",
      "Referat, Hausarbeit",
      "keine Prüfung",
      "unbenotet",
    ])
      expect(mayHaveExamDate(none), none).toBe(false);
    for (const exam of [
      "",
      "Klausur oder Hausarbeit",
      "Mündliche Prüfung (20 Min.)",
      "Hausarbeit oder mündliche Prüfung (Seminar)",
      "Bachelorarbeit (12 CP) und mündliche Abschlussprüfung (30 Min., 6 CP)",
      "Master's thesis (75 %) and oral exam (45 min., 25 %); colloquium",
      "Schriftliche Ausarbeitung im Seminar oder Vorlesungsprüfung",
      "je nach Veranstaltung",
      "Portfolio (75 %) und praktische Prüfung (25 %)",
      "Wird noch bekannt gegeben.",
      "Prüfungsleistung nach Modulhandbuch",
      "Depends on chosen course (table: W/T/P)",
    ])
      expect(mayHaveExamDate(exam), exam).toBe(true);
  });

  it("drops no catalog's wording that speaks of an exam unread: a new one here is read before it joins the list", () => {
    const denied =
      /(?:keine|ohne|no)\s+(?:(?:module|studienbegleitende)\s+)?(?:modul)?(?:prüfung|exam)\p{L}*|portfolioprüfung/giu;
    const wordings = PROGRAMMES.flatMap(({ id }) => bundledCatalog(id).modules.map((m) => m.assessment));
    const speaksOfExam = [...new Set(wordings)].filter(
      (text) => !mayHaveExamDate(text) && /prüfung|klausur|\bexam|\btest(?!ament)/i.test(text.replace(denied, "")),
    );
    expect(speaksOfExam.sort()).toEqual([
      "Formative Prüfung (zwei Textanalysen und ein Essay)",
      "Hausarbeit; mindestens eine Modulprüfung in DLT-MA-06 oder DLT-MA-07",
      "Kompetenzübergreifende Modulprüfung (Portfolio)",
      "Laborprojekt von 8 Wochen: testiertes Protokoll und mündliche Präsentation, unbenotet",
      "Laborprojekt von 8 Wochen: testiertes Protokoll und mündliche Präsentation, unbenotet (in einem akademischen Labor in Tübingen)",
      "Module exam: theory-based research design (study paper)",
      "Modulprüfung Hausarbeit oder Portfolio (in M3.2 oder M3.3); zwei Semester (3.1 Wintersemester, 3.2/3.3 Sommersemester)",
      "Modulprüfung Hausarbeit oder Projektarbeit (im Lehrforschungsseminar 2)",
      "Modulprüfung Hausarbeit und Präsentation, Referat oder Werkstück (im Lehrforschungsseminar 3)",
      "Praktikumsbericht und Praktikumszeugnis, Anerkennung durch den Prüfungsausschuss, unbenotet",
      "Praktikumsnachweis: alle Versuche protokolliert, unbenotetes Testat",
      "Studienleistungen (Testate, Übungsblätter), unbenotet; 7 CP frei wählbare Veranstaltungen",
    ]);
  });

  it("reads an assessment as oral only where it names nothing written or other non-oral form, and classifies pure non-exams as other", () => {
    expect(examForm("Lecture: Oral Exam")).toBe("oral");
    expect(examForm("Mündliche Prüfung (20 Min.)")).toBe("oral");
    expect(examForm("Klausur 60 min oder mündlich")).toBe("written");
    expect(examForm("Lecture: written exam, or oral examination, or assignments")).toBe("written");
    expect(examForm("Vorlesung: Klausur (60 Minuten)")).toBe("written");
    expect(examForm("Schriftlich")).toBe("written");
    expect(examForm("Written")).toBe("written");
    expect(examForm("Oral/written depending on number of students")).toBe("written");
    expect(
      examForm("Übungen müssen (unbenotet) bestanden werden. Schriftliche/mündliche Abschlussprüfung (benotet)."),
    ).toBe("written");
    expect(examForm("schriftliche und/oder mündliche Prüfungsleistung")).toBe("written");
    expect(examForm("")).toBe("written");
    expect(examForm("Hausarbeit oder mündliche Prüfung")).toBe("other");
    expect(examForm("Essay oder mündliche Prüfung")).toBe("other");
    expect(examForm("Keine Prüfung (Oral Communication I, unbenotet)")).toBe("other");
    expect(examForm("Hausarbeit")).toBe("other");
    expect(examForm("Portfolio")).toBe("other");
    expect(examForm("Essay")).toBe("other");
    expect(examForm("Schriftliche Ausarbeitung")).toBe("other");
    expect(examForm("Written thesis")).toBe("other");
    expect(examForm("Written essays")).toBe("other");
    expect(examForm("Mündliche Präsentation und schriftliche Ausarbeitung")).toBe("other");
    expect(examForm("keine")).toBe("other");
    expect(withdrawalDeadline(brpo, "2027-02-01", "other")).toBeNull();
  });

  it("takes the form Alma names before the catalog's, the catalog's where Alma names none, and no day for a word it doesn't know", () => {
    const catalog = bundledCatalog("bsc-medieninformatik-po2021");
    const moduleCode = catalog.modules.find(
      (m) => /^klausur/i.test(m.assessment) && !/mündlich/i.test(m.assessment),
    )!.code;
    const as = (form?: string) => {
      const alma = { entry: "", on: "2027-01-18", day: "2027-02-01", ...(form === undefined ? {} : { form }) };
      return examFormsOf({ moduleCode, alma, source: "alma", start: alma.day }, catalog).join(" or ");
    };
    expect(as("Mündliche Prüfung")).toBe("oral");
    expect(as("Hausarbeit")).toBe("other");
    for (const oral of ["mdl. Prüfung", "Mündliche Prüfung, Termin wird noch bekannt gegeben"])
      expect(as(oral), oral).toBe("oral");
    const open = [
      "Prüfungsform unbekannt",
      "TBD",
      "wird noch bekannt gegeben",
      "Modulprüfung",
      "Elektronische Prüfung",
    ];
    for (const form of [undefined, ...open]) expect(as(form), form).toBe("written");
    for (const form of open) expect(namesExam(form), form).toBeNull();
    for (const both of ["Klausur oder mündliche Prüfung", "schriftlich/mündlich"])
      expect(as(both), both).toBe("written or oral");
    // Only the topic is open.
    for (const paper of ["Hausarbeit, Thema wird noch bekannt gegeben", "Hausarbeit (Thema wird noch bekannt gegeben)"])
      expect([as(paper), namesExam(paper)], paper).toEqual(["other", false]);
    // A form of its own that the app can't place may have an earlier day than the catalog's.
    for (const strange of ["Lehrprobe", "praktische Prüfung", "Kolloquium"]) expect(as(strange), strange).toBe("other");
  });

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
  });

  it("puts the withdrawal on the working day before a written exam, the sixth before an oral one (BRPO § 22 Abs. 1)", () => {
    // Monday 1 February 2027: Friday 29 January, Saturdays not counted.
    expect(withdrawalDeadline(brpo, "2027-02-01", "written")).toBe("2027-01-29");
    expect(withdrawalDeadline(brpo, "2027-02-01", "oral")).toBe("2027-01-22");
    expect(
      withdrawalDeadline({ ...brpo, withdrawal: { ...brpo.withdrawal, oralWorkingDays: null } }, "2027-02-01", "oral"),
    ).toBeNull();
  });

  it("dates the M.Sc.'s withdrawal as the B.Sc.'s (MRPO § 22 Abs. 1), Saturdays not counted", () => {
    const mrpo = part("mrpo2021");
    // Monday 1 February 2027: written until Friday 29 January, oral until the sixth working day before, Friday 22 January.
    expect(withdrawalDeadline(mrpo, "2027-02-01", "written")).toBe("2027-01-29");
    expect(withdrawalDeadline(mrpo, "2027-02-01", "oral")).toBe("2027-01-22");
    // Wednesday 3 February: oral until Tuesday 26 January (six working days back over a weekend, its Saturday not one of them).
    expect(withdrawalDeadline(mrpo, "2027-02-03", "oral")).toBe("2027-01-26");
    expect(mrpo.withdrawal.unconfirmed).toBeUndefined();
    expect(mrpo.withdrawal.sources).toEqual([
      expect.objectContaining({ doc: "MRPO 2021", ref: "§ 22 Abs. 1", page: "S. 124", kind: "ordinance" }),
    ]);
  });

  it("gives no withdrawal date where the rule isn't confirmed (B.Ed.: twelve working days)", () => {
    expect(withdrawalDeadline(part("bed2015"), "2027-02-01", "written")).toBeNull();
    expect(part("bed2015").withdrawal.unconfirmed).toBe(true);
    expect(withdrawalDeadline(part("med2018"), "2027-02-01", "written")).toBe("2027-01-29");
  });

  it("gives the written exam's day but no oral one where only the oral one is in doubt (M.Ed. at the ZITh)", () => {
    expect(withdrawalDeadline(part("med2018-zith"), "2027-02-01", "written")).toBe("2027-01-29");
    expect(withdrawalDeadline(part("med2018-zith"), "2027-02-01", "oral")).toBeNull();
    expect(withdrawalDeadline(part("med2018"), "2027-02-01", "oral")).toBe("2027-01-22");
  });

  it("gives the certificate three working days only where an FAQ says so, none in the Lehramt", () => {
    expect(certificateDeadline(brpo, "2027-02-04")).toBe("2027-02-09");
    expect(certificateDeadline(part("krpo2021"), "2027-02-04")).toBe("2027-02-09");
    expect(certificateDeadline(part("mrpo2021"), "2027-02-04")).toBe("2027-02-09");
    expect(certificateDeadline(part("med2018"), "2027-02-04")).toBeNull();
    expect(brpo.illness.certificate?.sources.every((source) => source.kind === "office")).toBe(true);
  });

  it("gives Psychologie's students the certificate by the third calendar day, as its Klausuren page says", () => {
    for (const id of ["brpo2021-psychologie", "mrpo2021-psychologie"]) {
      const psychologie = part(id);
      // An exam on a Thursday: the Sunday after, the day itself.
      expect(certificateDeadline(psychologie, "2027-02-04"), id).toBe("2027-02-07");
      expect(
        psychologie.illness.certificate?.sources.map((source) => source.kind),
        id,
      ).toEqual(["website"]);
      // The university's ordinances otherwise, as `-uni` gives them.
      const uni = part(id.replace("-psychologie", "-uni"));
      expect({ ...psychologie, id: uni.id, illness: uni.illness }, id).toEqual(uni);
    }
  });

  it("gives Informatik and Biologie three working days for the certificate, matching the base ordinance otherwise", () => {
    const cases: readonly [string, string, "website" | "office"][] = [
      ["brpo2021-informatik", "brpo2021-uni", "website"],
      ["mrpo2021-informatik", "mrpo2021-uni", "website"],
      ["brpo2021-biologie", "brpo2021-uni", "office"],
      ["mrpo2021-biologie", "mrpo2021-uni", "office"],
      ["bed2015-biologie", "bed2015-mnf", "office"],
      ["med2018-biologie", "med2018", "office"],
    ];
    for (const [id, baseId, kind] of cases) {
      const procedure = part(id);
      const base = part(baseId);
      // Thursday 4 February 2027 + 3 working days (Saturdays not counted) = Tuesday 9 February 2027.
      expect(certificateDeadline(procedure, "2027-02-04"), id).toBe("2027-02-09");
      expect(
        procedure.illness.certificate?.sources.map((source) => source.kind),
        id,
      ).toEqual([kind]);
      expect({ ...procedure, id: base.id, illness: base.illness }, id).toEqual(base);
    }
  });

  it("gives another department's student the university's ordinances without WiWi's FAQ deadline", () => {
    for (const id of ["brpo2021-uni", "krpo2021-uni", "mrpo2021-uni"]) {
      const uni = part(id);
      expect(uni.illness.certificate, id).toBeNull();
      expect(certificateDeadline(uni, "2027-02-04"), id).toBeNull();
      // Same rules as WiWi's entry otherwise, cited from the university's publication of 2021.
      expect(withdrawalDeadline(uni, "2027-02-01", "written"), id).toBe(
        withdrawalDeadline(part(id.replace("-uni", "")), "2027-02-01", "written"),
      );
      expect(
        uni.withdrawal.sources.every((source) => source.url?.endsWith("/amtliche-bekanntmachungen/2021/")),
        id,
      ).toBe(true);
    }
  });

  it("sets the first retake two semesters after the failed exam's semester", () => {
    expect(retakeDeadline(brpo, "WS 2026/27")).toBe("WS 2027/28");
    expect(retakeDeadline(part("med2018"), "SS 2027")).toBe("SS 2028");
    expect(retakeDeadline({ ...brpo, retake: { ...brpo.retake, withinSemesters: [] } }, "WS 2026/27")).toBeNull();
  });

  // BT 2026 § 9 (AmtlBek 16/2026 S. 341): the first retake "spätestens im ersten Semester nach dem ersten, nichtbestandenen Versuch",
  // the second one semester after the first retake, "abweichend von § 26 Abs. 2 Sätze 1 und 2 MRPO".
  it("sets M.Sc. Advanced Biochemistry's first retake in the semester after the failed exam, each counted from the attempt before", () => {
    const procedure = examProcedureOf("msc-advanced-biochemistry-po2026");
    expect(procedure && retakeDeadline(procedure, "WS 2026/27")).toBe("SS 2027");
    expect(procedure && retakeDeadline(procedure, "SS 2027")).toBe("WS 2027/28");
    expect(procedure && retakeDeadline(procedure, "SS 2027", 2)).toBe("WS 2027/28");
    expect(procedure && retakeDeadline(procedure, "WS 2027/28", 3)).toBeNull();
    expect(procedure?.retake).toMatchObject({
      maxAttempts: 3,
      withinSemesters: [1, 1],
      fromPrevious: true,
      graceWeeks: 4,
    });
    expect(procedure?.retake.sources[0]).toMatchObject({
      doc: "BT Advanced Biochemistry M.Sc. 2026",
      ref: "§ 9",
      page: "S. 341",
    });
    // Its other MRPO rules stay those of every other department's Master.
    expect(procedure && withdrawalDeadline(procedure, "2027-02-01", "oral")).toBe(
      withdrawalDeadline(part("mrpo2021-uni"), "2027-02-01", "oral"),
    );
  });

  it("honors attempt, withinSemesters[attempt - 1], and fromPrevious in retakeDeadline", () => {
    // fromPrevious absent/false: attempt 1 works, attempt > 1 returns null (deadline counts from first failure or is unspecified).
    expect(retakeDeadline(brpo, "WS 2026/27", 1)).toBe("WS 2027/28");
    expect(retakeDeadline(brpo, "SS 2027", 2)).toBeNull();
    expect(retakeDeadline(part("biochemie-bsc-at2014"), "SS 2027", 2)).toBeNull();
    // fromPrevious: true with distinct per-retake spans uses withinSemesters[attempt - 1].
    const custom: ExamProcedure = {
      ...brpo,
      retake: { ...brpo.retake, maxAttempts: 3, withinSemesters: [1, 2], fromPrevious: true },
    };
    expect(retakeDeadline(custom, "WS 2026/27", 1)).toBe("SS 2027");
    expect(retakeDeadline(custom, "SS 2027", 2)).toBe("SS 2028");
    expect(retakeDeadline(custom, "SS 2028", 3)).toBeNull();
    // Invalid / exhausted attempt returns null.
    expect(retakeDeadline(custom, "WS 2026/27", 0)).toBeNull();
    expect(retakeDeadline(part("jura-nf2020"), "WS 2026/27", 2)).toBeNull();
  });
});
