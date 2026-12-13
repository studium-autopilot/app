/**
 * The rules of the Fachbereich Wirtschaftswissenschaft's Bachelor, Nebenfach and Lehramt programmes over the whole study, next to
 * their catalogs: the PO, the last study semester for all exams, the track choice where it falls inside the study, thesis admission
 * and topic round, the Erasmus application, the Gesamtnote and Zusatzleistungen. Taken from the Besondere Teile, the general parts,
 * the Studienfachberatung's FAQ and the department's pages (as of 11.11.2026), each with its paragraph and page; what no source
 * says is null, never another programme's value. `cut` is null where the ordinance doesn't say whether the Gesamtnote is cut or
 * rounded (§ 35 cites § 19 Abs. 3 Satz 2, not Satz 3).
 */
import type { StudyRules } from "../types";
import { BRPO, KRPO, AT_BED, AT_MED, BT_BED_2020, BT_BED, BT_MED, BT_ECOBA, BT_IBA, BT_IE, BT_NF_BWL, BT_NF_VWL, FAQ, WEBSITE, MUSTERPLAN } from "./wiwiSources";

export const WIWI_BACHELOR_RULES: readonly StudyRules[] = [
  {
    catalogId: "bed-wiwi-po2015",
    po: { name: "PO 2015", from: null, until: null, sources: [AT_BED, BT_BED] },
    procedure: "bed2015",
    allExamsBy: { studySemester: 12, sources: [{ ...AT_BED, ref: "§ 8a S. 1", page: "S. 478" }, { ...AT_BED, ref: "§ 8a S. 2", page: "S. 478" }] },
    trackChoice: null,
    thesis: {
      admission: { wording: "Bei einer Arbeit in Wirtschaftswissenschaft: alle Module des Fachs bis einschließlich zum 3. Studiensemester", ects: null, sources: [{ ...BT_BED, ref: "§ 6", page: "S. 15" }, { ...AT_BED, ref: "§ 15 Nr. 2", page: "S. 483" }] },
      allocation: null,
    },
    abroadApplication: null,
    grade: { wording: "Fachnote: Schnitt aller benoteten Module des Fachs nach ECTS gewichtet", decimals: 1, cut: true, sources: [{ ...BT_BED, ref: "§ 8", page: "S. 15" }, { ...BT_BED, ref: "§ 8 S. 2", page: "S. 15" }, { ...AT_BED, ref: "§ 14 Abs. 3 S. 2", page: "S. 482" }] },
    additional: { maxEcts: 22, wording: "nur Module des M.Ed. vorab", sources: [{ ...BT_BED_2020, ref: "BT II 24 § 3 Abs. 4 (neu)", page: "S. 364" }] },
  },
  {
    catalogId: "bsc-iba-po2023",
    po: { name: "PO 2023", from: "WS 2023/24", until: null, sources: [{ ...BT_IBA, ref: "§ 15 S. 2", page: "S. 323" }] },
    procedure: "brpo2021",
    allExamsBy: { studySemester: 10, sources: [{ ...BT_IBA, ref: "§ 12 S. 1", page: "PDF-S. 5" }, { ...BT_IBA, ref: "§ 12 S. 2", page: "PDF-S. 5" }] },
    trackChoice: null,
    thesis: {
      admission: { wording: "Alle Module, die die Modultabelle bis einschließlich zum 3. Fachsemester vorsieht", ects: null, sources: [{ ...BT_IBA, ref: "§ 10", page: "PDF-S. 5" }, { ...WEBSITE, ref: "Vergabeverfahren" }] },
      allocation: { studySemester: 6, months: [6, 7], wording: "Das Prüfungsamt schreibt im Juni an; den Fragebogen bis zur genannten Frist zurückschicken (2026: 20. Juli)", sources: [{ ...WEBSITE, ref: "Vergabeverfahren" }, { ...FAQ, ref: "Bachelorarbeit" }] },
    },
    abroadApplication: { studySemester: 3, months: [11], wording: "Erasmus: Bewerbung beim Fachbereich über ILIAS, mit fünf Wunschhochschulen", sources: [{ ...WEBSITE, ref: "Bewerbung um einen Studienplatz" }] },
    grade: { wording: "66 % Schwerpunktbereiche und Bachelorarbeit, 34 % Pflichtbereich, Profilbildung und Sprache; SQ100 zählt nicht", decimals: 2, cut: null, sources: [{ ...BT_IBA, ref: "§ 13 Nr. 1", page: "PDF-S. 5" }, { ...BT_IBA, ref: "§ 13 Nr. 3", page: "PDF-S. 5" }, { ...BRPO, ref: "§ 35 Abs. 2", page: "S. 86" }] },
    additional: { maxEcts: 30, sources: [{ ...BT_IBA, ref: "§ 2 Abs. 3", page: "PDF-S. 2" }, { ...BRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 70" }] },
  },
  {
    catalogId: "bsc-ie-po2023",
    po: { name: "PO 2023", from: "WS 2023/24", until: null, sources: [{ ...BT_IE, ref: "§ 22 S. 2", page: "S. 333" }] },
    procedure: "brpo2021",
    allExamsBy: { studySemester: 9, sources: [{ ...BT_IE, ref: "§ 14 S. 1", page: "PDF-S. 8" }, { ...BT_IE, ref: "§ 14 S. 2", page: "PDF-S. 8" }] },
    trackChoice: { studySemester: 1, months: [1], day: 31, wording: "Double Degree: Bewerbung am Fachbereich bis 31. Januar des 1. Fachsemesters", sources: [{ ...BT_IE, ref: "§ 18", page: "PDF-S. 9" }] },
    thesis: {
      admission: { wording: "Standardvariante: alle Module, die die Modultabelle bis einschließlich zum 3. Fachsemester vorsieht", ects: null, sources: [{ ...BT_IE, ref: "§ 12", page: "PDF-S. 8" }, { ...BT_IE, ref: "§ 11 Abs. 2 S. 2", page: "PDF-S. 8" }] },
      allocation: { studySemester: 4, months: [6, 7], wording: "Das Prüfungsamt schreibt im Juni an; den Fragebogen bis zur genannten Frist zurückschicken (2026: 20. Juli)", sources: [{ ...WEBSITE, ref: "Vergabeverfahren" }, { ...FAQ, ref: "Bachelorarbeit" }] },
    },
    abroadApplication: { studySemester: 3, months: [11], wording: "Erasmus: Bewerbung beim Fachbereich über ILIAS, mit fünf Wunschhochschulen", sources: [{ ...WEBSITE, ref: "Bewerbung um einen Studienplatz" }] },
    grade: { wording: "Standardvariante: 66 % Schwerpunktbereiche und Bachelorarbeit, 34 % Pflichtbereich und International Profile, SQ100 zählt nicht; Double und Triple Degree: Schnitt aller benoteten Module nach ECTS gewichtet", decimals: 2, cut: null, sources: [{ ...BT_IE, ref: "§ 15 Abs. 1 Nr. 1", page: "PDF-S. 9" }, { ...BT_IE, ref: "§ 15 Abs. 2", page: "PDF-S. 9" }, { ...BRPO, ref: "§ 35 Abs. 2", page: "S. 86" }] },
    additional: { maxEcts: 30, sources: [{ ...BT_IE, ref: "§ 2 Abs. 3", page: "PDF-S. 2" }, { ...BRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 70" }] },
  },
  {
    catalogId: "ecoba-po2023",
    po: { name: "PO 2023", from: "WS 2023/24", until: null, sources: [{ ...BT_ECOBA, ref: "§ 15 S. 2", page: "S. 316" }] },
    procedure: "brpo2021",
    allExamsBy: { studySemester: 9, sources: [{ ...BT_ECOBA, ref: "§ 12 S. 1", page: "PDF-S. 6" }, { ...BT_ECOBA, ref: "§ 12 S. 2", page: "PDF-S. 6-7" }] },
    trackChoice: { studySemester: 3, sources: [{ ...MUSTERPLAN, ref: "Studienplan EcoBA", page: "PDF-S. 20" }] },
    thesis: {
      admission: { wording: "Alle Module, die die Modultabelle bis einschließlich zum 3. Fachsemester vorsieht", ects: null, sources: [{ ...BT_ECOBA, ref: "§ 10", page: "PDF-S. 6" }, { ...WEBSITE, ref: "Vergabeverfahren" }] },
      allocation: { studySemester: 4, months: [6, 7], wording: "Das Prüfungsamt schreibt im Juni an; den Fragebogen bis zur genannten Frist zurückschicken (2026: 20. Juli)", sources: [{ ...WEBSITE, ref: "Vergabeverfahren" }, { ...FAQ, ref: "Bachelorarbeit" }] },
    },
    abroadApplication: { studySemester: 3, months: [11], wording: "Erasmus: Bewerbung beim Fachbereich über ILIAS, mit fünf Wunschhochschulen", sources: [{ ...WEBSITE, ref: "Bewerbung um einen Studienplatz" }] },
    grade: { wording: "66 % Schwerpunktbereiche und Bachelorarbeit, 34 % die übrigen benoteten Module; SQ100 zählt nicht", decimals: 2, cut: null, sources: [{ ...BT_ECOBA, ref: "§ 13 Nr. 1", page: "PDF-S. 7" }, { ...BT_ECOBA, ref: "§ 13 Nr. 3", page: "PDF-S. 7" }, { ...BRPO, ref: "§ 35 Abs. 2", page: "S. 86" }] },
    additional: { maxEcts: 30, sources: [{ ...BT_ECOBA, ref: "§ 2 Abs. 3", page: "PDF-S. 2" }, { ...BRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 70" }] },
  },
  {
    catalogId: "med-wirtschaftswissenschaft-po2018",
    po: { name: "PO 2018", from: null, until: null, sources: [AT_MED, BT_MED] },
    procedure: "med2018",
    allExamsBy: { studySemester: 8, sources: [{ ...AT_MED, ref: "§ 8a S. 1", page: "S. 807" }, { ...AT_MED, ref: "§ 8a S. 2", page: "S. 807" }] },
    trackChoice: null,
    thesis: {
      admission: { wording: "Bei einer Arbeit in Wirtschaftswissenschaft: alle Module des Fachs bis einschließlich zum 3. Fachsemester", ects: null, sources: [{ ...BT_MED, ref: "BT § 6", page: "S. 953" }, { ...AT_MED, ref: "AT § 15 Nr. 4", page: "S. 812" }] },
      allocation: null,
    },
    abroadApplication: null,
    grade: { wording: "Fachnote: Schnitt der benoteten Module des Fachs nach ECTS gewichtet, ohne die Masterarbeit", decimals: 1, cut: true, sources: [{ ...BT_MED, ref: "BT § 8 S. 1", page: "S. 953" }, { ...AT_MED, ref: "AT § 21 Abs. 2 S. 1", page: "S. 817" }, { ...AT_MED, ref: "AT § 21 Abs. 2 S. 2", page: "S. 817" }] },
    additional: { maxEcts: 21, wording: "über alle Bereiche zusammen", sources: [{ ...AT_MED, ref: "AT § 1 Abs. 4 S. 4", page: "S. 797" }] },
  },
  {
    catalogId: "nf-bwl-po2023",
    po: { name: "PO 2023", from: "WS 2023/24", until: null, sources: [{ ...BT_NF_BWL, ref: "§ 11 S. 2", page: "S. 338" }] },
    procedure: "krpo2021",
    allExamsBy: { studySemester: 9, wording: "mit einem Hauptfach von 7 oder 8 Semestern 1 oder 2 Semester später", sources: [{ ...BT_NF_BWL, ref: "§ 9 S. 1", page: "PDF-S. 4" }, { ...BT_NF_BWL, ref: "§ 9 S. 2", page: "PDF-S. 4" }] },
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: { wording: "Fachnote: Schnitt aller benoteten Module des Nebenfachs nach ECTS gewichtet", decimals: 2, cut: null, sources: [{ ...BT_NF_BWL, ref: "§ 10", page: "PDF-S. 4" }, { ...KRPO, ref: "§ 35 Abs. 3 S. 2", page: "S. 109" }, { ...KRPO, ref: "§ 35 Abs. 2 S. 3", page: "S. 109" }] },
    additional: { maxEcts: 15, sources: [{ ...BT_NF_BWL, ref: "§ 2 Abs. 3", page: "PDF-S. 2" }, { ...KRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 92" }] },
  },
  {
    catalogId: "nf-vwl-po2023",
    po: { name: "PO 2023", from: "WS 2023/24", until: null, sources: [{ ...BT_NF_VWL, ref: "§ 11 S. 2", page: "S. 343" }] },
    procedure: "krpo2021",
    allExamsBy: { studySemester: 9, wording: "mit einem Hauptfach von 7 oder 8 Semestern 1 oder 2 Semester später", sources: [{ ...BT_NF_VWL, ref: "§ 9 S. 1", page: "PDF-S. 4" }, { ...BT_NF_VWL, ref: "§ 9 S. 2", page: "PDF-S. 4" }] },
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: { wording: "Fachnote: Schnitt aller benoteten Module des Nebenfachs nach ECTS gewichtet", decimals: 2, cut: null, sources: [{ ...BT_NF_VWL, ref: "§ 10", page: "PDF-S. 4" }, { ...KRPO, ref: "§ 35 Abs. 3 S. 2", page: "S. 109" }, { ...KRPO, ref: "§ 35 Abs. 2 S. 3", page: "S. 109" }] },
    additional: { maxEcts: 15, sources: [{ ...BT_NF_VWL, ref: "§ 2 Abs. 3", page: "PDF-S. 2" }, { ...KRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 92" }] },
  },
];
