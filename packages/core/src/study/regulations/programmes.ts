/**
 * The rules of each programme over the whole study, next to its catalog: the last study semester for all exams, the track
 * choice where it falls inside the study, thesis admission and topic round, the Erasmus application, the Gesamtnote and
 * Zusatzleistungen. Taken from the Besondere Teile, the general parts, the Studienfachberatung's FAQ and the department's pages
 * (as of 11.11.2026), each with its paragraph and page; what no source says is null, never another programme's value. `cut`
 * is null where the ordinance doesn't say whether the Gesamtnote is cut or rounded (§ 35 cites § 19 Abs. 3 Satz 2, not Satz 3).
 */
import type { StudyRules } from "./types";

/** The examinations office's downloads, where every ordinance of the department is. */
const ORDINANCES = "https://uni-tuebingen.de/einrichtungen/verwaltung/iv-studierende/zentrales-pruefungsamt/wirtschafts-und-sozialwissenschaftliche-faecher-und-theologien/fachbereich-wirtschaftswissenschaft/downloads/";
const BRPO = { doc: "BRPO 2021", kind: "ordinance" as const, url: ORDINANCES };
const MRPO = { doc: "MRPO 2021", kind: "ordinance" as const, url: ORDINANCES };
const KRPO = { doc: "KRPO 2021", kind: "ordinance" as const, url: ORDINANCES };
const AT_BED = { doc: "AT B.Ed. 2015", kind: "ordinance" as const, url: ORDINANCES };
const AT_MED = { doc: "AT M.Ed. 2018", kind: "ordinance" as const, url: ORDINANCES };
const BT_BED_2020 = { doc: "BT B.Ed. Wirtschaftswissenschaft (Änderung 2020)", kind: "ordinance" as const, url: ORDINANCES };
const BT_BED = { doc: "BT B.Ed. Wirtschaftswissenschaft", kind: "ordinance" as const, url: ORDINANCES };
const BT_MED = { doc: "BT M.Ed. Wirtschaftswissenschaft", kind: "ordinance" as const, url: ORDINANCES };
const BT_ECOBA = { doc: "BT EcoBA 2023", kind: "ordinance" as const, url: ORDINANCES };
const BT_IBA = { doc: "BT IBA 2023", kind: "ordinance" as const, url: ORDINANCES };
const BT_IE = { doc: "BT International Economics 2023", kind: "ordinance" as const, url: ORDINANCES };
const BT_AF = { doc: "BT Accounting and Finance 2023", kind: "ordinance" as const, url: ORDINANCES };
const BT_DS = { doc: "BT Data Science in Business and Economics 2023", kind: "ordinance" as const, url: ORDINANCES };
const BT_EF = { doc: "BT Economics and Finance 2023", kind: "ordinance" as const, url: ORDINANCES };
const BT_ECON = { doc: "BT Economics 2023", kind: "ordinance" as const, url: ORDINANCES };
const BT_EUECON = { doc: "BT European Economics 2023", kind: "ordinance" as const, url: ORDINANCES };
const BT_EUMGMT = { doc: "BT European Management 2023", kind: "ordinance" as const, url: ORDINANCES };
const BT_GM = { doc: "BT General Management 2023", kind: "ordinance" as const, url: ORDINANCES };
const BT_IB = { doc: "BT International Business 2023", kind: "ordinance" as const, url: ORDINANCES };
const BT_ME = { doc: "BT Management and Economics 2023", kind: "ordinance" as const, url: ORDINANCES };
const BT_QDS = { doc: "BT Quantitative Data Science Methods 2023", kind: "ordinance" as const, url: ORDINANCES };
const BT_NF_BWL = { doc: "BT Nebenfach BWL 2023", kind: "ordinance" as const, url: ORDINANCES };
const BT_NF_VWL = { doc: "BT Nebenfach VWL 2023", kind: "ordinance" as const, url: ORDINANCES };
const FAQ = { doc: "FAQ der Studienfachberatung", kind: "office" as const };
const WEBSITE = { doc: "Website des Fachbereichs", kind: "website" as const };
const MHB_MA = { doc: "Modulhandbuch Master", kind: "handbook" as const };
const MUSTERPLAN = { doc: "Musterplan", kind: "modelPlan" as const };

export const PROGRAMME_RULES: readonly StudyRules[] = [
  {
    catalogId: "bed-wiwi-po2015",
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
    catalogId: "msc-accounting-and-finance-po2023",
    procedure: "mrpo2021",
    allExamsBy: { studySemester: 6, wording: "1 Semester später, wer fehlende Bachelor-ECTS nachholt", sources: [{ ...BT_AF, ref: "§ 11 Abs. 1 S. 1", page: "PDF-S. 5" }, { ...BT_AF, ref: "§ 11 Abs. 1 S. 2", page: "PDF-S. 5" }] },
    trackChoice: null,
    thesis: {
      admission: { wording: "Mindestens 30 ECTS aus den Grundlagenbereichen, dem Vertiefungsbereich und Advanced Topics", ects: 30, sources: [{ ...BT_AF, ref: "§ 10", page: "PDF-S. 4" }, { ...MHB_MA, ref: "Studienplan M.Sc. Accounting and Finance", page: "PDF-S. 6" }] },
      allocation: null,
    },
    abroadApplication: { studySemester: 1, months: [11], wording: "Erasmus: Bewerbung beim Fachbereich über ILIAS, mit fünf Wunschhochschulen", sources: [{ ...WEBSITE, ref: "Bewerbung um einen Studienplatz" }] },
    grade: { wording: "Schnitt aller benoteten Module nach ECTS gewichtet, ohne Module für fehlende Bachelor-ECTS", decimals: 2, cut: null, sources: [{ ...BT_AF, ref: "§ 12 Abs. 1", page: "PDF-S. 5" }, { ...BT_AF, ref: "§ 12 Abs. 2", page: "PDF-S. 5" }, { ...MRPO, ref: "§ 35 Abs. 2 S. 2", page: "S. 131" }] },
    additional: { maxEcts: 30, sources: [{ ...BT_AF, ref: "§ 3 Abs. 3", page: "PDF-S. 2" }, { ...MRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 115" }] },
  },
  {
    catalogId: "msc-data-science-in-business-and-economics-po2023",
    procedure: "mrpo2021",
    allExamsBy: { studySemester: 7, sources: [{ ...BT_DS, ref: "§ 11 S. 1", page: "PDF-S. 5" }, { ...BT_DS, ref: "§ 11 S. 2", page: "PDF-S. 5" }] },
    trackChoice: null,
    thesis: {
      admission: { wording: "Mindestens 30 ECTS aus den Modulen der Modultabelle, ohne Wahlbereich", ects: 30, sources: [{ ...BT_DS, ref: "§ 10", page: "PDF-S. 5" }] },
      allocation: null,
    },
    abroadApplication: { studySemester: 1, months: [11], wording: "Erasmus: Bewerbung beim Fachbereich über ILIAS, mit fünf Wunschhochschulen", sources: [{ ...WEBSITE, ref: "Bewerbung um einen Studienplatz" }] },
    grade: { wording: "Schnitt aller benoteten Module nach ECTS gewichtet", decimals: 2, cut: null, sources: [{ ...BT_DS, ref: "§ 12", page: "PDF-S. 5" }, { ...MRPO, ref: "§ 35 Abs. 2 S. 2", page: "S. 131" }, { ...MRPO, ref: "§ 19 Abs. 3 S. 3", page: "S. 123" }] },
    additional: { maxEcts: 30, sources: [{ ...BT_DS, ref: "§ 3 Abs. 3", page: "PDF-S. 2" }, { ...MRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 115" }] },
  },
  {
    catalogId: "msc-economics-and-finance-po2023",
    procedure: "mrpo2021",
    allExamsBy: { studySemester: 7, sources: [{ ...BT_EF, ref: "§ 11 S. 1", page: "PDF-S. 5" }, { ...BT_EF, ref: "§ 11 S. 2", page: "PDF-S. 5" }] },
    trackChoice: null,
    thesis: {
      admission: { wording: "Mindestens 27 ECTS aus den Modulen der Modultabelle, ohne Free Elective Studies", ects: 27, sources: [{ ...BT_EF, ref: "§ 10", page: "PDF-S. 5" }] },
      allocation: null,
    },
    abroadApplication: { studySemester: 1, months: [11], wording: "Erasmus: Bewerbung beim Fachbereich über ILIAS, mit fünf Wunschhochschulen", sources: [{ ...WEBSITE, ref: "Bewerbung um einen Studienplatz" }] },
    grade: { wording: "Schnitt aller benoteten Module nach ECTS gewichtet", decimals: 2, cut: null, sources: [{ ...BT_EF, ref: "§ 12", page: "PDF-S. 5" }, { ...MRPO, ref: "§ 35 Abs. 2 S. 2", page: "S. 131" }, { ...MRPO, ref: "§ 19 Abs. 3 S. 3", page: "S. 123" }] },
    additional: { maxEcts: 30, sources: [{ ...BT_EF, ref: "§ 3 Abs. 3", page: "PDF-S. 2" }, { ...MRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 115" }] },
  },
  {
    catalogId: "msc-economics-po2023",
    procedure: "mrpo2021",
    allExamsBy: { studySemester: 7, sources: [{ ...BT_ECON, ref: "§ 16 S. 1", page: "PDF-S. 9" }, { ...BT_ECON, ref: "§ 16 S. 2", page: "PDF-S. 9" }] },
    trackChoice: null,
    thesis: {
      admission: { wording: "Mindestens 30 ECTS aus den Modulen der Modultabellen, ohne Free Elective Studies", ects: 30, sources: [{ ...BT_ECON, ref: "§ 15", page: "PDF-S. 9" }, { ...MHB_MA, ref: "Curriculum M.Sc. Economics", page: "PDF-S. 19" }] },
      allocation: null,
    },
    abroadApplication: { studySemester: 1, months: [11], wording: "Erasmus: Bewerbung beim Fachbereich über ILIAS, mit fünf Wunschhochschulen", sources: [{ ...WEBSITE, ref: "Bewerbung um einen Studienplatz" }] },
    grade: { wording: "Schnitt aller benoteten Module nach ECTS gewichtet", decimals: 2, cut: null, sources: [{ ...BT_ECON, ref: "§ 17", page: "PDF-S. 9" }, { ...MRPO, ref: "§ 35 Abs. 2 S. 2", page: "S. 131" }, { ...MRPO, ref: "§ 19 Abs. 3 S. 3", page: "S. 123" }] },
    additional: { maxEcts: 30, sources: [{ ...BT_ECON, ref: "§ 3 Abs. 3", page: "PDF-S. 3" }, { ...MRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 115" }] },
  },
  {
    catalogId: "msc-european-economics-po2023",
    procedure: "mrpo2021",
    allExamsBy: { studySemester: 7, sources: [{ ...BT_EUECON, ref: "§ 13 S. 1", page: "PDF-S. 6" }, { ...BT_EUECON, ref: "§ 13 S. 2", page: "PDF-S. 6" }] },
    trackChoice: null,
    thesis: {
      admission: { wording: "Mindestens 30 ECTS aus den Bereichen der Modultabelle deiner Variante", ects: 30, sources: [{ ...BT_EUECON, ref: "§ 12", page: "PDF-S. 6" }] },
      allocation: null,
    },
    abroadApplication: null,
    grade: { wording: "Schnitt aller benoteten Module nach ECTS gewichtet", decimals: 2, cut: null, sources: [{ ...BT_EUECON, ref: "§ 14", page: "PDF-S. 7" }, { ...MRPO, ref: "§ 35 Abs. 2 S. 2", page: "S. 131" }, { ...MRPO, ref: "§ 19 Abs. 3 S. 3", page: "S. 123" }] },
    additional: { maxEcts: 30, sources: [{ ...BT_EUECON, ref: "§ 3 Abs. 3", page: "PDF-S. 3" }, { ...MRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 115" }] },
  },
  {
    catalogId: "msc-european-management-po2023",
    procedure: "mrpo2021",
    allExamsBy: { studySemester: 7, sources: [{ ...BT_EUMGMT, ref: "§ 13 S. 1", page: "PDF-S. 7" }, { ...BT_EUMGMT, ref: "§ 13 S. 2", page: "PDF-S. 7" }] },
    trackChoice: null,
    thesis: {
      admission: { wording: "Mindestens 30 ECTS aus den Bereichen der Modultabelle", ects: 30, sources: [{ ...BT_EUMGMT, ref: "§ 12", page: "PDF-S. 6" }] },
      allocation: null,
    },
    abroadApplication: null,
    grade: { wording: "Schnitt aller benoteten Module nach ECTS gewichtet", decimals: 2, cut: null, sources: [{ ...BT_EUMGMT, ref: "§ 14", page: "PDF-S. 7" }, { ...MRPO, ref: "§ 35 Abs. 2 S. 2", page: "S. 131" }, { ...MRPO, ref: "§ 19 Abs. 3 S. 3", page: "S. 123" }] },
    additional: { maxEcts: 30, sources: [{ ...BT_EUMGMT, ref: "§ 3 Abs. 3", page: "PDF-S. 3" }, { ...MRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 115" }] },
  },
  {
    catalogId: "msc-general-management-po2023",
    procedure: "mrpo2021",
    allExamsBy: { studySemester: 6, wording: "1 Semester später, wer fehlende Bachelor-ECTS nachholt", sources: [{ ...BT_GM, ref: "§ 11 Abs. 1 S. 1", page: "PDF-S. 5" }, { ...BT_GM, ref: "§ 11 Abs. 1 S. 2", page: "PDF-S. 5" }] },
    trackChoice: null,
    thesis: {
      admission: { wording: "Mindestens 30 ECTS aus Modulen außerhalb des Wahlbereichs", ects: 30, sources: [{ ...BT_GM, ref: "§ 10", page: "PDF-S. 5" }, { ...MHB_MA, ref: "Studienplan M.Sc. General Management, Masterarbeit", page: "PDF-S. 58" }] },
      allocation: null,
    },
    abroadApplication: { studySemester: 1, months: [11], wording: "Erasmus: Bewerbung beim Fachbereich über ILIAS, mit fünf Wunschhochschulen", sources: [{ ...WEBSITE, ref: "Bewerbung um einen Studienplatz" }] },
    grade: { wording: "Schnitt aller benoteten Module nach ECTS gewichtet, ohne Module für fehlende Bachelor-ECTS", decimals: 2, cut: null, sources: [{ ...BT_GM, ref: "§ 12 Abs. 1", page: "PDF-S. 5" }, { ...MRPO, ref: "§ 35 Abs. 2 S. 2", page: "S. 131" }, { ...MRPO, ref: "§ 19 Abs. 3 S. 3", page: "S. 123" }] },
    additional: { maxEcts: 30, sources: [{ ...BT_GM, ref: "§ 3 Abs. 3", page: "PDF-S. 2" }, { ...MRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 115" }] },
  },
  {
    catalogId: "msc-international-business-po2023",
    procedure: "mrpo2021",
    allExamsBy: { studySemester: 7, sources: [{ ...BT_IB, ref: "§ 14 S. 1", page: "PDF-S. 8" }, { ...BT_IB, ref: "§ 14 S. 2", page: "PDF-S. 8" }] },
    trackChoice: null,
    thesis: {
      admission: { wording: "Mindestens 30 ECTS aus Modulen außerhalb des Wahlbereichs", ects: 30, sources: [{ ...BT_IB, ref: "§ 13", page: "PDF-S. 8" }, { ...MHB_MA, ref: "Studienplan M.Sc. International Business", page: "PDF-S. 69" }] },
      allocation: null,
    },
    abroadApplication: null,
    grade: { wording: "Schnitt aller benoteten Module nach ECTS gewichtet", decimals: 2, cut: null, sources: [{ ...BT_IB, ref: "§ 15", page: "PDF-S. 8" }, { ...MRPO, ref: "§ 35 Abs. 2 S. 2", page: "S. 131" }, { ...MRPO, ref: "§ 19 Abs. 3 S. 3", page: "S. 123" }] },
    additional: { maxEcts: 30, sources: [{ ...BT_IB, ref: "§ 3 Abs. 3", page: "PDF-S. 3" }, { ...MRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 115" }] },
  },
  {
    catalogId: "msc-management-and-economics-po2023",
    procedure: "mrpo2021",
    allExamsBy: { studySemester: 6, wording: "1 Semester später, wer fehlende Bachelor-ECTS nachholt", sources: [{ ...BT_ME, ref: "§ 11 Abs. 1 S. 1", page: "PDF-S. 5" }, { ...BT_ME, ref: "§ 11 Abs. 1 S. 2", page: "PDF-S. 5" }] },
    trackChoice: null,
    thesis: {
      admission: { wording: "Mindestens 30 ECTS aus den Modulen der Modultabelle, ohne Free Elective Studies", ects: 30, sources: [{ ...BT_ME, ref: "§ 10", page: "PDF-S. 5" }] },
      allocation: null,
    },
    abroadApplication: { studySemester: 1, months: [11], wording: "Erasmus: Bewerbung beim Fachbereich über ILIAS, mit fünf Wunschhochschulen", sources: [{ ...WEBSITE, ref: "Bewerbung um einen Studienplatz" }] },
    grade: { wording: "Schnitt aller benoteten Module nach ECTS gewichtet, ohne Module für fehlende Bachelor-ECTS", decimals: 2, cut: null, sources: [{ ...BT_ME, ref: "§ 12 Abs. 1", page: "PDF-S. 5" }, { ...MRPO, ref: "§ 35 Abs. 2 S. 2", page: "S. 131" }, { ...MRPO, ref: "§ 19 Abs. 3 S. 3", page: "S. 123" }] },
    additional: { maxEcts: 30, sources: [{ ...BT_ME, ref: "§ 3 Abs. 3", page: "PDF-S. 2" }, { ...MRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 115" }] },
  },
  {
    catalogId: "msc-quantitative-data-science-methods-po2023",
    procedure: "mrpo2021",
    allExamsBy: { studySemester: 8, sources: [{ ...BT_QDS, ref: "§ 11 S. 1", page: "S. 21" }, { ...BT_QDS, ref: "§ 11 S. 2", page: "S. 21" }] },
    trackChoice: null,
    thesis: {
      admission: { wording: "Mindestens 60 ECTS", ects: 60, sources: [{ ...BT_QDS, ref: "§ 10", page: "S. 21" }] },
      allocation: null,
    },
    abroadApplication: { studySemester: 1, months: [11], wording: "Erasmus: Bewerbung beim Fachbereich über ILIAS, mit fünf Wunschhochschulen", sources: [{ ...WEBSITE, ref: "Bewerbung um einen Studienplatz" }] },
    grade: { wording: "Schnitt aller benoteten Module nach ECTS gewichtet", decimals: 2, cut: null, sources: [{ ...BT_QDS, ref: "§ 13", page: "S. 22" }, { ...MRPO, ref: "§ 35 Abs. 2 S. 2", page: "S. 131" }, { ...MRPO, ref: "§ 19 Abs. 3 S. 3", page: "S. 123" }] },
    additional: { maxEcts: 60, sources: [{ ...BT_QDS, ref: "§ 3 Abs. 3", page: "S. 18" }, { ...MRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 115" }] },
  },
  {
    catalogId: "nf-bwl-po2023",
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
    procedure: "krpo2021",
    allExamsBy: { studySemester: 9, wording: "mit einem Hauptfach von 7 oder 8 Semestern 1 oder 2 Semester später", sources: [{ ...BT_NF_VWL, ref: "§ 9 S. 1", page: "PDF-S. 4" }, { ...BT_NF_VWL, ref: "§ 9 S. 2", page: "PDF-S. 4" }] },
    trackChoice: null,
    thesis: null,
    abroadApplication: null,
    grade: { wording: "Fachnote: Schnitt aller benoteten Module des Nebenfachs nach ECTS gewichtet", decimals: 2, cut: null, sources: [{ ...BT_NF_VWL, ref: "§ 10", page: "PDF-S. 4" }, { ...KRPO, ref: "§ 35 Abs. 3 S. 2", page: "S. 109" }, { ...KRPO, ref: "§ 35 Abs. 2 S. 3", page: "S. 109" }] },
    additional: { maxEcts: 15, sources: [{ ...BT_NF_VWL, ref: "§ 2 Abs. 3", page: "PDF-S. 2" }, { ...KRPO, ref: "§ 2 Abs. 5 S. 2", page: "S. 92" }] },
  },
];
