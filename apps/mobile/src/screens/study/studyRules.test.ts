import { bundledCatalog, publishedCalendar, studyProgress, type MilestoneKind, type StudyData } from "@studium-autopilot/core";
import { describe, expect, it } from "vitest";
import { studyRuleGroups } from "./studyRules";

const study = (catalogId: string, track = "open", studyStart = "WS 2026/27"): StudyData => ({
  catalog: bundledCatalog(catalogId),
  calendar: publishedCalendar(),
  profile: { studyStart, track, leaveSemesters: [] },
  modules: [],
  events: [],
  eventStates: [],
  courses: [],
});
/** Rule texts keep their parts together with no-break spaces (`tie`); compared here with plain ones. */
const plainOf = <T,>(value: T): T => JSON.parse(JSON.stringify(value).split(String.fromCharCode(160)).join(" ")) as T;
const groups = (data: StudyData) => plainOf(studyRuleGroups(data, studyProgress(data, "2026-11-11"), (kind: MilestoneKind) => kind));

describe("the Studienreise's rules", () => {
  it("lists EcoBA's steps with the dates the path gives them, then grade and Zusatzleistungen, each with its source", () => {
    const list = groups(study("ecoba-po2023"));
    expect(list.map((g) => `${g.title}: ${g.lines[0]?.text} | ${g.lines[0]?.basis}`)).toEqual([
      "chooseTrack: Bis zum Beginn des 3. Fachsemesters (01.10.2027) | laut Musterplan",
      "abroadApplication: Im November des 3. Fachsemesters (2027). Erasmus: Bewerbung beim Fachbereich über ILIAS, mit fünf Wunschhochschulen | laut Website des Fachbereichs",
      "thesisAllocation: Im Juni/Juli ab dem 4. Fachsemester (2028). Das Prüfungsamt schreibt im Juni an; den Fragebogen bis zur genannten Frist zurückschicken (2026: 20. Juli) | laut FAQ der Studienfachberatung",
      "thesis: Zulassung: Alle Module, die die Modultabelle bis einschließlich zum 3. Fachsemester vorsieht | laut § 10 BT EcoBA 2023",
      "allExams: Alle Prüfungen bis zum Ende des 9. Fachsemesters (31.03.2031), sonst erlischt der Prüfungsanspruch | laut § 12 S. 1 BT EcoBA 2023",
      "Gesamtnote: 66 % Schwerpunktbereiche und Bachelorarbeit, 34 % die übrigen benoteten Module; SQ100 zählt nicht; 2 Nachkommastellen, abgeschnitten (für die Gesamtnote sagt die Ordnung das nicht ausdrücklich) | laut § 13 Nr. 1 BT EcoBA 2023",
      "Zusatzleistungen: Bis zu 30 ECTS über den Abschluss hinaus; sie zählen nicht in die Note | laut § 2 Abs. 3 BT EcoBA 2023",
    ]);
    expect(list.at(-1)?.lines[0]?.sources).toBe("§ 2 Abs. 3 BT EcoBA 2023, PDF-S. 2 · § 2 Abs. 5 S. 2 BRPO 2021, S. 70");
  });

  it("keeps a summer start's steps without a year where its semesters hold no such month", () => {
    const list = groups(study("ecoba-po2023", "open", "SS 2026"));
    expect(list.find((g) => g.title === "abroadApplication")?.lines[0]?.text).toMatch(/^Im November des 3\. Fachsemesters\. Erasmus/);
  });

  it("has only what a programme's rules say: a Master without track choice and topic round, a Nebenfach without thesis", () => {
    expect(groups(study("msc-economics-po2023", "standard")).map((g) => g.title)).toEqual(["abroadApplication", "thesis: Zulassung", "allExams", "Gesamtnote", "Zusatzleistungen"]);
    const minor = groups(study("nf-vwl-po2023"));
    expect(minor.map((g) => g.title)).toEqual(["allExams", "Gesamtnote", "Zusatzleistungen"]);
    expect(minor[0]?.lines[0]?.text).toContain("mit einem Hauptfach von 7 oder 8 Semestern 1 oder 2 Semester später");
    expect(groups(study("med-wirtschaftswissenschaft-po2018", "withThesis")).find((g) => g.title === "Gesamtnote")?.lines[0]?.text).toContain("eine Nachkommastelle, abgeschnitten");
  });
});
