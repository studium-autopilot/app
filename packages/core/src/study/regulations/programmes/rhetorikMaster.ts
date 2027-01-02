/**
 * The rules of M.A. Allgemeine Rhetorik over the whole study: PO 2026 (AmtlBek 2026 Nr. 2) and PO 2023 (AmtlBek 2022 Nr. 25) under
 * the MRPO 2021 with retake deadlines of their own (`mrpo2021-rhetorik`), PO 2019 (AmtlBek 2019 Nr. 6) under Rhetorik's own general
 * part of 2013. PO 2023 keeps its students until "31.09.2030", read as 30.09.2030, PO 2019 until 31.03.2028. Each with its
 * paragraph and page (read 02.01.2027).
 */
import type { RuleSource, StudyRules } from "../types";
import { MRPO_GRADE, NO_MRPO_ADDITIONAL, PHIL_ORDINANCES } from "./philSources";

const ordinance = (doc: string) => ({ doc, kind: "ordinance" as const, url: PHIL_ORDINANCES });
const BT_2026 = ordinance("BT M.A. Allgemeine Rhetorik 2026");
const BT_2023 = ordinance("BT M.A. Allgemeine Rhetorik 2022");
const BT_2019 = ordinance("BT M.A. Allgemeine Rhetorik 2019");
const AT_2013 = ordinance("AT M.A. Allgemeine Rhetorik 2013");

const rules = (
  year: 2026 | 2023 | 2019,
  po: Omit<StudyRules["po"], "name">,
  own: {
    procedure: string;
    admission: { wording: string; source: RuleSource };
    grade: { wording: string; cut: true | null; sources: readonly RuleSource[] };
    additional: StudyRules["additional"];
  },
): StudyRules => ({
  catalogId: `ma-allgemeine-rhetorik-po${year}`,
  po: { name: `PO ${year}`, ...po },
  procedure: own.procedure,
  allExamsBy: null,
  trackChoice: {
    studySemester: 2,
    wording:
      "Eines der drei Profile; die Ordnung nennt keinen Termin, der Studienverlaufsplan beginnt den Profilbereich im 2. Fachsemester",
    sources: [
      {
        doc: "Modulhandbuch M.A. Allgemeine Rhetorik",
        ref: "2.2",
        page: "S. 9-11",
        kind: "modelPlan",
        url: PHIL_ORDINANCES,
      },
    ],
  },
  thesis: {
    admission: { wording: own.admission.wording, ects: 90, sources: [own.admission.source] },
    allocation: null,
  },
  abroadApplication: null,
  grade: {
    wording: `45 % Masterarbeit, 15 % mündliche Prüfung, ${own.grade.wording}, 20 % Schnitt der drei Profilmodule`,
    decimals: 2,
    cut: own.grade.cut,
    sources: own.grade.sources,
  },
  additional: own.additional,
});

const GENERAL_MEAN = "20 % einfacher Schnitt der benoteten Module des Allgemeinen Teils";

export const RHETORIK_MASTER_RULES: readonly StudyRules[] = [
  rules(
    2026,
    { from: "WS 2026/27", until: null, sources: [{ ...BT_2026, ref: "§ 13 S. 2", page: "S. 23" }] },
    {
      procedure: "mrpo2021-rhetorik",
      admission: {
        wording: "Mindestens 90 CP aus den Modulen des Studiengangs",
        source: { ...BT_2026, ref: "§ 11", page: "S. 23" },
      },
      grade: { wording: GENERAL_MEAN, cut: null, sources: [{ ...BT_2026, ref: "§ 12", page: "S. 23" }, MRPO_GRADE] },
      additional: NO_MRPO_ADDITIONAL,
    },
  ),
  rules(
    2023,
    {
      from: "SS 2023",
      until: "2030-09-30",
      sources: [
        { ...BT_2023, ref: "§ 13 S. 2", page: "S. 641" },
        { ...BT_2026, ref: "§ 13 S. 3", page: "S. 23" },
      ],
    },
    {
      procedure: "mrpo2021-rhetorik",
      admission: {
        wording: "Mindestens 90 CP aus den Modulen des Studiengangs",
        source: { ...BT_2023, ref: "§ 11", page: "S. 641" },
      },
      grade: { wording: GENERAL_MEAN, cut: null, sources: [{ ...BT_2023, ref: "§ 12", page: "S. 641" }, MRPO_GRADE] },
      additional: NO_MRPO_ADDITIONAL,
    },
  ),
  rules(
    2019,
    {
      from: "WS 2019/20",
      until: "2028-03-31",
      sources: [
        { ...BT_2019, ref: "§ 11 S. 2", page: "S. 182" },
        { ...BT_2023, ref: "§ 13 S. 3", page: "S. 641" },
      ],
    },
    {
      procedure: "rhetorik-ma2013",
      admission: {
        wording:
          "90 CP bis zur Meldung zur Prüfung, regelmäßige Teilnahme an den Veranstaltungen des Allgemeinen Teils und Englischkenntnisse",
        source: { ...BT_2019, ref: "§ 8", page: "S. 182" },
      },
      grade: {
        // The ordinance names the "Fachnote des allgemeinen Teils" and doesn't define it; the two later POs form the plain mean.
        wording: "20 % Fachnote des Allgemeinen Teils (hier als einfacher Schnitt seiner benoteten Module)",
        cut: true,
        sources: [
          { ...BT_2019, ref: "§ 10", page: "S. 182" },
          { ...AT_2013, ref: "§ 21 Abs. 2 S. 2", page: "S. 212" },
          { ...AT_2013, ref: "§ 14 Abs. 3 S. 2", page: "S. 208" },
        ],
      },
      additional: null,
    },
  ),
];
