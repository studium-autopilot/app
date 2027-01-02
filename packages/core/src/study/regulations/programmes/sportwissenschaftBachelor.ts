/**
 * The rules of the Institut für Sportwissenschaft's B.Sc. over the whole study, next to its catalogs: one programme per Profil, as
 * each has its own admission, table of modules and thesis admission. The PO 2026 follows the BRPO 2021 and has no
 * Orientierungsprüfung, only a deadline for module 5 (BT § 13); the PO 2018, under its own general part, keeps the students who
 * started before WS 2026/27 until 31.03.2031. Coaching im Sport exists only since the PO 2026. `cut` is null for the PO 2026 as for
 * every Rahmenordnung programme (§ 35 cites § 19 Abs. 3 Satz 2, not Satz 3).
 */
import { atSport, SPORT_BSC_2018 } from "../generalPartsSport";
import type { ImportedExams, StudyRules } from "../types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const ordinance = (doc: string, year: number) => ({ doc, kind: "ordinance" as const, url: `${AMTLBEK}${year}/` });
const BRPO = ordinance("BRPO 2021", 2021);
const BT_2026 = ordinance("BT B.Sc. Sportwissenschaft 2026", 2026);
const BT_2018 = ordinance("BT B.Sc. Sportwissenschaft 2018", 2018);
const MHB_2018 = {
  doc: "Modulhandbuch B.Sc. Sportwissenschaft 2018",
  kind: "handbook" as const,
  url: "https://uni-tuebingen.de/de/12867",
};
/** BT 2026 § 14 S. 2 and AT 2018 § 10a S. 3: "es sei denn", the student isn't answerable for missing the deadline. */
const NO_FAULT = "später, wer die Fristüberschreitung nicht zu vertreten hat";
const ABROAD =
  "https://uni-tuebingen.de/fakultaeten/wirtschafts-und-sozialwissenschaftliche-fakultaet/faecher/fachbereich-sozialwissenschaften/sportwissenschaft/studium/auslandsstudium/europaeischer-austausch/";
const abroadPage = (ref: string, path: string) => ({
  doc: "Website des Instituts",
  ref,
  kind: "website" as const,
  url: `${ABROAD}${path}`,
});
/**
 * The institute takes applications from the 2nd study semester on, in January for the winter and in July for the summer: the first
 * is July of the 2nd. It dates each round anew, so the rule holds the month and only the wording the published days.
 */
const ERASMUS = {
  studySemester: 2,
  months: [7],
  wording:
    "Erasmus+ beim Institut: Bewerbung ab dem 2. Fachsemester, jeden Januar fürs folgende Winter- und jeden Juli fürs folgende Sommersemester (22.01.2027 fürs WS 2027/28, 16.07.2027 fürs SS 2028)",
  sources: [
    abroadPage("Bewerbungsprozess", "bewerbungsprozess/"),
    abroadPage("Europäischer Austausch", ""),
    abroadPage("FAQ zum Sport-Erasmus-Semester", "faq/"),
  ],
};
const GRADE = "Schnitt aller benoteten Module nach CP gewichtet; Praktikum und Schlüsselqualifikationen sind unbenotet";

const po2026 = (slug: string, admission: string): StudyRules => ({
  catalogId: `bsc-sportwissenschaft-${slug}-po2026`,
  po: {
    name: "PO 2026",
    from: "WS 2026/27",
    until: null,
    sources: [{ ...BT_2026, ref: "§ 17 S. 2", page: "S. 50" }],
  },
  procedure: "brpo2021-uni",
  allExamsBy: { studySemester: 12, wording: NO_FAULT, sources: [{ ...BT_2026, ref: "§ 14", page: "S. 50" }] },
  trackChoice: null,
  thesis: {
    admission: {
      wording: `Bestanden: ${admission}`,
      ects: null,
      sources: [{ ...BT_2026, ref: "§ 12", page: "S. 49 f." }],
    },
    allocation: null,
  },
  abroadApplication: ERASMUS,
  grade: {
    wording: GRADE,
    decimals: 2,
    cut: null,
    sources: [
      { ...BT_2026, ref: "§ 15", page: "S. 50" },
      { ...BRPO, ref: "§ 35 Abs. 2", page: "S. 86" },
    ],
  },
  additional: {
    maxEcts: 30,
    wording: "nur Module des Studiengangs",
    sources: [
      { ...BT_2026, ref: "§ 3 Abs. 3", page: "S. 42" },
      { ...BRPO, ref: "§ 2 Abs. 5", page: "S. 70" },
    ],
  },
});

/** AT § 27 Abs. 5: withdrawal, illness, no-show and cheating as in the programme the exam comes from; § 21 has no such rule for retakes. */
const importedFrom = (procedure: string, modules: readonly string[]): ImportedExams => ({
  modules,
  procedure,
  sources: [atSport("§ 27 Abs. 5", "S. 631")],
});
const WIWI = ["B110", "S100", "SPW-BS18-12_WiWi 3", "B180", "B130", "B200", "B220", "B240", "B290", "B321"];
// The MEWB codes are the B.A. Medienwissenschaft 2019's. All five exams are written or papers, and its successor under the KRPO
// 2021 has the same day for a written one.
const MEDIEN = ["MEWB-G1", "MEWB-G2", "MEWB-G3", "SPW-BS18-12_MeWi 4", "SPW-BS18-12_MeWi 5"];

/**
 * `modules`: what the handbook asks for, which is narrower than the ordinance's 30 CP; both are said, the ordinance's first.
 * `orientation`: the Profil's module in the Orientierungsprüfung beside module 5 (BT § 9 Abs. 1).
 */
const po2018 = (
  slug: string,
  orientation: string,
  pool: string,
  modules: string,
  page: string,
  importedExams?: ImportedExams,
): StudyRules => ({
  catalogId: `bsc-sportwissenschaft-${slug}-po2018`,
  po: {
    name: "PO 2018",
    from: "WS 2018/19",
    until: "2031-03-31",
    sources: [
      { ...BT_2018, ref: "§ 14 S. 2", page: "S. 639" },
      { ...BT_2026, ref: "§ 17 S. 3-5", page: "S. 50 f." },
    ],
    changeBy: {
      date: "2027-03-31",
      to: "PO 2026",
      wording:
        "Das Formular hat das Prüfungsamt; unterschrieben geht es auch als Scan per Mail. Ohne Antrag gilt für dich weiter die PO 2018, für Prüfungen nach dem 31.03.2031 die PO 2026. Beim Wechsel wird Bestandenes nach der PO 2026 angerechnet, Fehlversuche in derselben Prüfung zählen weiter",
      sources: [
        { ...BT_2026, ref: "§ 17 S. 3-7", page: "S. 50 f." },
        {
          doc: "Zentrales Prüfungsamt, Sportwissenschaft",
          ref: "Antrag auf Wechsel in die PO 2026",
          kind: "website",
          url: "https://uni-tuebingen.de/einrichtungen/verwaltung/iv-studierende/zentrales-pruefungsamt/wirtschafts-und-sozialwissenschaftliche-faecher-und-theologien/fachbereich-sozialwissenschaften/sportwissenschaft/",
        },
      ],
    },
  },
  procedure: "at-sport-bsc-2018",
  orientationRetake: {
    ...SPORT_BSC_2018.retake,
    modules: ["SPW-BS18-5", orientation],
    maxAttempts: 2,
    withinSemesters: [1],
    sources: [
      atSport("§ 7b S. 2", "S. 619"),
      atSport("§ 21 Abs. 1 S. 1", "S. 627"),
      { ...BT_2018, ref: "§ 9 Abs. 1", page: "S. 638" },
    ],
  },
  ...(importedExams ? { importedExams } : {}),
  allExamsBy: { studySemester: 12, wording: NO_FAULT, sources: [atSport("§ 10a", "S. 621")] },
  trackChoice: null,
  thesis: {
    admission: {
      wording: `Orientierungsprüfung bestanden und mindestens 30 CP aus den Modulen ${pool}; laut Modulhandbuch müssen ${modules} bestanden sein`,
      ects: null,
      sources: [
        { ...BT_2018, ref: "§ 11", page: "S. 639" },
        atSport("§ 17 Nr. 2", "S. 625"),
        { ...MHB_2018, ref: "Modul Bachelorarbeit", page },
      ],
    },
    allocation: null,
  },
  abroadApplication: ERASMUS,
  grade: {
    wording: GRADE,
    decimals: 2,
    cut: true,
    sources: [{ ...BT_2018, ref: "§ 13", page: "S. 639" }, atSport("§ 23 Abs. 2, § 16 Abs. 3 S. 2", "S. 629, 624")],
  },
  additional: null,
});

export const SPORTWISSENSCHAFT_BACHELOR_RULES: readonly StudyRules[] = [
  po2026(
    "gesundheitsfoerderung",
    "Vertiefung im Bereich Gesundheitsförderung II (Modul 11_Ges 2) und Innere Medizin und medizinische Trainingstherapie (12_Med 2)",
  ),
  po2026(
    "sportmanagement",
    "Vertiefung im Bereich Sportmanagement II (Modul 11_SM 2) und Mathematische Methoden der Wirtschaftswissenschaft (S100)",
  ),
  po2026(
    "medien-und-kommunikation",
    "Vertiefung im Bereich Medien und Kommunikation II (Modul 11_MK 2) und Einführung in die Methoden der Medienforschung (12_MeWi 2)",
  ),
  po2026(
    "coaching-im-sport",
    "Vertiefung im Bereich Coaching im Sport I (Modul 11_Coa 1) und Naturwissenschaftliche Perspektiven auf Training und Wettkampf (12_Coa 1)",
  ),
  po2018(
    "gesundheitsfoerderung",
    "SPW-BS-12_Med 1",
    "6, 11_Ges 1, 11_Ges 2 und 12_Med 2",
    "die Module 6, 11_Ges 2 und 12_Med 2",
    "S. 25",
  ),
  po2018(
    "sportmanagement",
    "B110",
    "6, 11_SM 1, 11_SM 2 und S100",
    "die Module 6, 11_SM 2 und S100",
    "S. 29",
    importedFrom("brpo2021-uni", WIWI),
  ),
  po2018(
    "medien-und-kommunikation",
    "MEWB-G1",
    "6, 11_MK 1, 11_MK 2 und 12_MeWi 2",
    "die Module 6, 11_MK 2 und 12_MeWi 2",
    "S. 33",
    importedFrom("at-mew-ba-2019", MEDIEN),
  ),
];
