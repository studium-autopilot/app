/**
 * The rules of the Institut für Erziehungswissenschaft's Bachelors over the whole study, next to their catalogs: the B.A.
 * Erziehungswissenschaft und Soziale Arbeit/Erwachsenenbildung under its own general part (2012, amended 2018), and its successor,
 * the B.A. Soziale Arbeit und Weiterbildung under the BRPO 2021. Each rule with its paragraph and the page of the Amtliche
 * Bekanntmachungen (read 12.12.2026); what no source says is null, never another programme's value.
 */
import { orientationRetake } from "../orientationRetake";
import type { StudyRules } from "../types";

const ORDINANCES =
  "https://uni-tuebingen.de/fakultaeten/wirtschafts-und-sozialwissenschaftliche-fakultaet/faecher/fachbereich-sozialwissenschaften/erziehungswissenschaft/downloads/pruefungsordnungen/";
const HANDBOOKS =
  "https://uni-tuebingen.de/fakultaeten/wirtschafts-und-sozialwissenschaftliche-fakultaet/faecher/fachbereich-sozialwissenschaften/erziehungswissenschaft/downloads/modulhandbuecher/";
const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";

const AT_EW = { doc: "AT B.A. Erziehungswissenschaft 2012", kind: "ordinance" as const, url: ORDINANCES };
const BT_EW = { doc: "BT B.A. Erziehungswissenschaft 2012", kind: "ordinance" as const, url: ORDINANCES };
const EW_2018 = {
  doc: "Änderung 2018 der PO B.A. Erziehungswissenschaft",
  kind: "ordinance" as const,
  url: ORDINANCES,
};
const PLAN_EW = { doc: "Modulhandbuch B.A. Erziehungswissenschaft", kind: "modelPlan" as const, url: HANDBOOKS };
const BT_SAW = {
  doc: "BT B.A. Soziale Arbeit und Weiterbildung 2026",
  kind: "ordinance" as const,
  url: `${AMTLBEK}2026/`,
};
const BRPO = { doc: "BRPO 2021", kind: "ordinance" as const, url: `${AMTLBEK}2021/` };

export const ERZIEHUNGSWISSENSCHAFT_RULES: readonly StudyRules[] = [
  {
    catalogId: "ba-erziehungswissenschaft-po2018",
    po: {
      name: "PO 2018",
      from: "WS 2018/19",
      until: "2030-03-31",
      sources: [
        { ...EW_2018, ref: "Nr. 6 (AT § 34 Abs. 1 S. 2)", page: "S. 691" },
        { ...BT_SAW, ref: "§ 14 S. 3", page: "S. 164" },
      ],
    },
    procedure: "ew-ba2012",
    orientationRetake: orientationRetake(
      ["EWSA-1", "EWSA-2"],
      {
        maxAttempts: 3,
        withinSemesters: [2, 2],
        wording:
          "Wie oft du sie wiederholen darfst, sagt die Ordnung seit der Änderung von 2018 nicht mehr. Frag dein Prüfungsamt, bevor du mit einem 3. Versuch rechnest",
      },
      [
        { ...EW_2018, ref: "Nr. 1 (AT § 9 S. 2)", page: "S. 690" },
        { ...AT_EW, ref: "§ 24 Abs. 1 S. 1 und Abs. 2 S. 1", page: "S. 19" },
        { ...BT_EW, ref: "§ 8", page: "S. 28" },
      ],
    ),
    allExamsBy: { studySemester: 9, sources: [{ ...EW_2018, ref: "Nr. 2 (AT § 13 S. 2)", page: "S. 690" }] },
    trackChoice: {
      studySemester: 2,
      wording:
        "Die Ordnung nennt keinen Termin; der Studienverlaufsplan trennt die Studienschwerpunkte ab dem 2. Semester (Modul 7a/7b)",
      sources: [{ ...PLAN_EW, ref: "Studienverlaufspläne", page: "S. 12 f." }],
    },
    thesis: {
      admission: {
        wording:
          "Erfolgreiche Teilnahme an den Lehrveranstaltungen bis einschließlich zum 4. Studiensemester und die Prüfungsanmeldung zu Modul 10",
        ects: null,
        sources: [
          { ...BT_EW, ref: "§ 9 Nr. 1", page: "S. 28" },
          { ...EW_2018, ref: "Nr. 8 (BT § 9 Nr. 2)", page: "S. 693" },
          { ...AT_EW, ref: "§ 20", page: "S. 17" },
        ],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "Module 2 bis 10 doppelt, Modul 11 (Bachelorarbeit) fünffach, Module 12 bis 14 einfach; Summe durch 28. Modul 1 (unbenotet) und Modul 15 zählen nicht",
      decimals: 2,
      cut: true,
      sources: [
        { ...BT_EW, ref: "§ 11", page: "S. 28" },
        { ...EW_2018, ref: "Nr. 9 (BT § 11 S. 3)", page: "S. 693" },
        { ...AT_EW, ref: "§ 26 Abs. 2 mit § 19 Abs. 3 S. 2", page: "S. 16, 20" },
      ],
    },
    // Neither part says anything about ECTS beyond the 180.
    additional: null,
  },
  {
    catalogId: "ba-soziale-arbeit-und-weiterbildung-po2026",
    po: {
      name: "PO 2026",
      from: "WS 2026/27",
      until: null,
      sources: [{ ...BT_SAW, ref: "§ 14 S. 2", page: "S. 164" }],
    },
    procedure: "brpo2021-uni",
    allExamsBy: { studySemester: 10, sources: [{ ...BT_SAW, ref: "§ 11", page: "S. 163" }] },
    trackChoice: {
      studySemester: 2,
      wording: "Profilbereich nach dem ersten Studiensemester wählen",
      sources: [{ ...BT_SAW, ref: "§ 4 Abs. 1 S. 2", page: "S. 161" }],
    },
    thesis: {
      admission: {
        wording: "Alle CP der Module, die die Modultabelle bis einschließlich zum 3. Fachsemester vorsieht",
        ects: null,
        sources: [{ ...BT_SAW, ref: "§ 10", page: "S. 163" }],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      wording:
        "Module 2 bis 10 doppelt, Modul 13 (Bachelorarbeit) fünffach, Module 11, 12 und 15 einfach; Summe durch 26 (Sozialpädagogik/Soziale Arbeit) oder 28 (Erwachsenenbildung/Weiterbildung). Modul 16 zählt nicht",
      decimals: 2,
      cut: null,
      sources: [
        { ...BT_SAW, ref: "§ 12", page: "S. 163" },
        { ...BRPO, ref: "§ 35 Abs. 2", page: "S. 86" },
      ],
    },
    additional: {
      maxEcts: 30,
      sources: [
        { ...BT_SAW, ref: "§ 2 Abs. 3", page: "S. 159" },
        { ...BRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 70" },
      ],
    },
  },
];
