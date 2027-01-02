/**
 * The rules of the Institut für Erziehungswissenschaft's masters: Bildung und Erziehung, Erwachsenenbildung/Weiterbildung,
 * Forschung und Entwicklung in der Sozialpädagogik/Sozialen Arbeit, Schulforschung und Schulentwicklung, the last two also part
 * time. All four have a PO 2025 under the MRPO 2021, in force from WS 2025/26, and the one before; three of those have a general
 * part of their own (`generalPartsEducation.ts`). Every rule with its paragraph and page (read 02.01.2027); what no source says
 * is null.
 */
import type { RuleSource, StudyRules } from "../types";
import { allExamsBy, handbook, masterGrade, published, thesisAfter, thesisFrom, type Cite } from "./educationSources";

const IFE =
  "https://uni-tuebingen.de/fakultaeten/wirtschafts-und-sozialwissenschaftliche-fakultaet/faecher/fachbereich-sozialwissenschaften/erziehungswissenschaft/";
const HANDBOOKS = `${IFE}downloads/modulhandbuecher/`;

const MRPO = published("MRPO 2021", 2021);
const KPG_2025 = published("BT M.A. Bildung und Erziehung 2025", 2025);
const KPG_2017 = published("BT M.A. Bildung und Erziehung 2017", 2017);
const EBWB_2025 = published("BT M.A. Erwachsenenbildung/Weiterbildung 2025", 2025);
const EBWB_2012 = published("AT M.A. Erwachsenenbildung/Weiterbildung 2012", 2012);
const EBWB_2016 = published("1. Änderung BT M.A. Erwachsenenbildung/Weiterbildung 2016", 2016);
const FESA_2025 = published("BT M.A. Forschung und Entwicklung in der Sozialpädagogik/Sozialen Arbeit 2025", 2025);
const FESA_2022 = published("BT M.A. Forschung und Entwicklung in der Sozialpädagogik/Sozialen Arbeit 2022", 2022);
const SFSE_2025 = published("BT M.A. Schulforschung und Schulentwicklung 2025", 2025);
const SFSE_2012 = published("AT M.A. Schulforschung und Schulentwicklung 2012", 2012);
const SFSE_2016 = published("1. Änderung BT M.A. Schulforschung und Schulentwicklung 2016", 2016);
const MHB_KPG = handbook("Modulhandbuch M.A. Bildung und Erziehung, 07/2018", HANDBOOKS);
const MHB_EBWB = handbook("Modulhandbuch M.A. Erwachsenenbildung/Weiterbildung, PO 2025", HANDBOOKS);
const MHB_EBWB_2012 = handbook("Modulhandbuch M.A. Erwachsenenbildung/Weiterbildung, WiSe 2018/19", HANDBOOKS);
const PLAN_FESA = handbook("Modulhandbuch M.A. Sozialpädagogik/Soziale Arbeit, PO 2025", HANDBOOKS, "modelPlan");
const PLAN_FESA_2022 = handbook("Modulhandbuch M.A. Sozialpädagogik/Soziale Arbeit, PO 2022", HANDBOOKS, "modelPlan");
const PLAN_SFSE_2012 = handbook("Modulhandbuch M.A. Schulforschung und Schulentwicklung, 2021", HANDBOOKS, "modelPlan");
const MHB_SFSE_2012 = handbook("Modulhandbuch M.A. Schulforschung und Schulentwicklung, 2021", HANDBOOKS);
const MHB_SFSE = handbook("Modulhandbuch M.A. Schulforschung und Schulentwicklung, PO 2025", HANDBOOKS);

/** The Institute's Erasmus+ deadline ("vor dem 1. März"), two semesters before the one its handbook names. */
const erasmus = (
  studySemester: number,
  suits: string,
  recommended: RuleSource,
  book = "Modulhandbuch",
): StudyRules["abroadApplication"] => ({
  studySemester,
  months: [2],
  day: 28,
  wording: `ERASMUS+: Bewerbung am Institut vor dem 1. März (erasmus@ife.uni-tuebingen.de); laut ${book} passt ${suits}`,
  sources: [
    {
      doc: "FAQ des Instituts",
      ref: "Auslandssemester",
      kind: "website",
      url: `${IFE}studium/studienberatung-faq/auslandssemester/`,
    },
    recommended,
  ],
});

/** Up to 30 CP beyond the degree, as each Besonderer Teil under the MRPO allows them. */
const upTo30 = (source: RuleSource) => ({ maxEcts: 30, sources: [source, MRPO("§ 2 Abs. 5", "S. 115")] });

/** The Gesamtnote under a general part of 2012 or 2017: two decimals, the rest cut (§ 21 Abs. 2 S. 2 with § 14 Abs. 3 S. 2). */
const ownGrade = (wording: string, source: RuleSource, at: Cite, page: string): StudyRules["grade"] => ({
  wording,
  decimals: 2,
  cut: true,
  sources: [source, at("§ 21 Abs. 2 S. 2", page)],
});

const KPG_GRADE = "40 % Masterthesis, 40 % Module 1 bis 4 (je 10 %), 20 % Modul 5 (Studienprojekt)";
const SFSE_GRADE =
  "30 % Abschlussmodul, 15 % Praktikum (Modul 6a oder 6b), 55 % Schnitt aller übrigen benoteten Module nach CP";
const FESA_GRADE =
  "30 % Masterthesis, 20 % Studienprojekt, 50 % Schnitt der Module 1 bis 5.2 nach CP. Die Module 7, 8 und die staatliche Anerkennung (9.1, 9.2) zählen nicht";

/** Modules 9.1 and 9.2 instead of 8: settled in a talk in the 1st semester, so chosen by the start of the 2nd, where 9.1 begins. */
const recognitionChoice = (talk: RuleSource, plan: RuleSource): StudyRules["trackChoice"] => ({
  studySemester: 2,
  wording:
    "Staatliche Anerkennung: Kläre im 1. Fachsemester mit der Studienberatung, ob du sie erwirbst; sie soll dich zu einem Gespräch einladen. Im Studienverlauf beginnt Modul 9.1 im 2. Semester",
  sources: [
    talk,
    {
      doc: "Website des Studiengangs",
      ref: "Hinweis zur staatlichen Anerkennung",
      kind: "website",
      url: `${IFE}abteilungen/sozialpaedagogik/masterstudiengang/hinweis-zur-staatlichen-anerkennung/`,
    },
    plan,
  ],
});

/** Sozialpädagogik/Soziale Arbeit: the full- and part-time catalogs differ in their plan and their last semester only. */
const fesa2025 = (
  catalogId: string,
  lastSemester: number,
  abroad: StudyRules["abroadApplication"],
  planPage: string,
): StudyRules => ({
  catalogId,
  procedure: "mrpo2021-uni",
  po: { name: "PO 2025", from: "WS 2025/26", until: null, sources: [FESA_2025("§ 15 S. 2", "S. 72")] },
  allExamsBy: allExamsBy(lastSemester, FESA_2025("§ 11", "S. 71 f.")),
  trackChoice: recognitionChoice(FESA_2025("§ 12", "S. 71"), PLAN_FESA("Studienverlauf", planPage)),
  thesis: thesisAfter("Module 1, 2 und 7 bestanden", null, FESA_2025("§ 10", "S. 71")),
  abroadApplication: abroad,
  grade: { wording: FESA_GRADE, decimals: 1, cut: true, sources: [FESA_2025("§ 13", "S. 71")] },
  additional: upTo30(FESA_2025("§ 3 Abs. 3", "S. 68")),
});

const sfse2025 = (catalogId: string, lastSemester: number, abroad: StudyRules["abroadApplication"]): StudyRules => ({
  catalogId,
  procedure: "mrpo2021-schulforschung",
  po: { name: "PO 2025", from: "WS 2025/26", until: null, sources: [SFSE_2025("§ 14 S. 2", "S. 78")] },
  allExamsBy: allExamsBy(lastSemester, SFSE_2025("§ 11", "S. 78")),
  trackChoice: null,
  thesis: thesisFrom(60, SFSE_2025("§ 10", "S. 78")),
  abroadApplication: abroad,
  grade: masterGrade(SFSE_GRADE, SFSE_2025("§ 12", "S. 78")),
  additional: upTo30(SFSE_2025("§ 3 Abs. 3", "S. 74")),
});

/** Its students moved to the PO 2025 unless they asked to stay (BT 2025 § 14 S. 3 and 4). */
const sfse2012 = (
  catalogId: string,
  placementSemester: number,
  planPage: string,
  abroad: StudyRules["abroadApplication"],
): StudyRules => ({
  catalogId,
  procedure: "schulforschung-ma2012",
  po: {
    name: "PO 2012",
    from: "WS 2016/17",
    until: "2029-09-30",
    onRequestBy: "2026-03-31",
    sources: [SFSE_2016("Art. 2 S. 2", "S. 59"), SFSE_2025("§ 14 S. 3 und 4", "S. 78 f.")],
  },
  allExamsBy: null,
  trackChoice: {
    studySemester: placementSemester,
    wording: `Entwicklungspraktikum (6a) oder Forschungspraktikum (6b): Die Ordnung nennt keinen Termin; das Praktikum liegt im Studienverlauf ab dem ${placementSemester}. Semester`,
    sources: [PLAN_SFSE_2012("Studienverlauf", planPage)],
  },
  thesis: thesisFrom(60, SFSE_2016("Art. 1 (§ 8)", "S. 58")),
  abroadApplication: abroad,
  grade: ownGrade(
    "Mit Modul 6b: 30 % Abschlussmodul, 15 % Modul 6b, 55 % Schnitt der übrigen benoteten Module nach CP. Mit Modul 6a (unbenotet): 30 % Abschlussmodul, 70 % Schnitt der übrigen",
    SFSE_2016("Art. 1 (§ 10)", "S. 59"),
    SFSE_2012,
    "S. 303",
  ),
  // Neither part says anything about CP beyond the 120.
  additional: null,
});

const THIRD = "das 3. Fachsemester";
const THIRD_OR_FOURTH = "das 3. oder 4. Fachsemester";
const THIRD_YEAR = "das 3. Studienjahr";
/** The chapter of Schulforschung's handbooks that names the time abroad. */
const ABROAD = "Auslandsaufenthalte";

export const EDUCATION_MASTER_RULES: readonly StudyRules[] = [
  {
    catalogId: "ma-bildung-und-erziehung-kultur-politik-gesellschaft-po2025",
    procedure: "mrpo2021-uni",
    po: { name: "PO 2025", from: "WS 2025/26", until: null, sources: [KPG_2025("§ 13 S. 2", "S. 90")] },
    allExamsBy: null,
    trackChoice: null,
    thesis: thesisFrom(60, KPG_2025("§ 11", "S. 89")),
    // No handbook for this PO is published; the one for the PO 2017 recommends the semesters.
    abroadApplication: erasmus(
      1,
      THIRD_OR_FOURTH,
      MHB_KPG("Zeitfenster für mögliche Auslandsaufenthalte", "PDF-S. 6"),
      "Modulhandbuch der PO 2017",
    ),
    grade: masterGrade(KPG_GRADE, KPG_2025("§ 12", "S. 90")),
    additional: upTo30(KPG_2025("§ 3 Abs. 3", "S. 87")),
  },
  {
    catalogId: "ma-bildung-und-erziehung-kultur-politik-gesellschaft-po2017",
    procedure: "bildung-und-erziehung-ma2017",
    po: {
      name: "PO 2017",
      from: "WS 2017/18",
      until: "2028-09-30",
      sources: [KPG_2017("§ 11 S. 2", "S. 144"), KPG_2025("§ 13 S. 3", "S. 90")],
    },
    allExamsBy: null,
    trackChoice: null,
    thesis: thesisAfter("Mindestens 60 CP aus den Modulen 1 bis 7", 60, KPG_2017("§ 8", "S. 143")),
    abroadApplication: erasmus(1, THIRD_OR_FOURTH, MHB_KPG("Zeitfenster für mögliche Auslandsaufenthalte", "PDF-S. 6")),
    grade: ownGrade(
      KPG_GRADE,
      KPG_2017("§ 10", "S. 143"),
      published("AT M.A. Bildung und Erziehung 2017", 2017),
      "S. 135",
    ),
    additional: null,
  },
  {
    catalogId: "ma-erwachsenenbildung-weiterbildung-po2025",
    procedure: "mrpo2021-uni",
    po: { name: "PO 2025", from: "WS 2025/26", until: null, sources: [EBWB_2025("§ 14 S. 2", "S. 84")] },
    allExamsBy: allExamsBy(10, EBWB_2025("§ 12", "S. 84")),
    trackChoice: null,
    thesis: thesisFrom(60, EBWB_2025("§ 11", "S. 84")),
    abroadApplication: erasmus(1, THIRD_OR_FOURTH, MHB_EBWB("Möglichkeit eines Auslandssemesters", "PDF-S. 6")),
    grade: masterGrade(
      "30 % Masterarbeit, 20 % Studienprojekt (Modul 7), 50 % Schnitt der Module 1 bis 6 nach CP",
      EBWB_2025("§ 13", "S. 84"),
    ),
    additional: upTo30(EBWB_2025("§ 3 Abs. 3", "S. 81")),
  },
  {
    catalogId: "ma-erwachsenenbildung-weiterbildung-po2012",
    procedure: "erwachsenenbildung-ma2012",
    po: {
      name: "PO 2012",
      from: "WS 2016/17",
      until: "2029-09-30",
      sources: [EBWB_2016("Art. 2 S. 2", "S. 64"), EBWB_2025("§ 14 S. 3", "S. 84")],
    },
    allExamsBy: null,
    trackChoice: null,
    thesis: thesisAfter("Mindestens 60 CP aus den Modulen 1 bis 9", 60, EBWB_2016("Art. 1 (§ 8)", "S. 63")),
    abroadApplication: erasmus(
      1,
      THIRD_OR_FOURTH,
      MHB_EBWB_2012("Zeitfenster für mögliche Auslandsaufenthalte", "PDF-S. 6"),
    ),
    grade: ownGrade(
      "30 % Masterarbeit, 20 % Studienprojekt (Modul 6), 50 % Schnitt der übrigen benoteten Module nach CP",
      EBWB_2016("Art. 1 (§ 10)", "S. 63"),
      EBWB_2012,
      "S. 283",
    ),
    additional: null,
  },
  fesa2025(
    "ma-forschung-und-entwicklung-sozialpaedagogik-soziale-arbeit-po2025",
    10,
    erasmus(1, THIRD, PLAN_FESA("Studienverlauf Vollzeit", "PDF-S. 7")),
    "PDF-S. 7 f.",
  ),
  fesa2025(
    "ma-forschung-und-entwicklung-sozialpaedagogik-soziale-arbeit-teilzeit-po2025",
    20,
    erasmus(5, "das 7. Fachsemester", PLAN_FESA("Studienverlauf Teilzeit", "PDF-S. 9")),
    "PDF-S. 9 f.",
  ),
  {
    catalogId: "ma-forschung-und-entwicklung-sozialpaedagogik-soziale-arbeit-po2022",
    procedure: "mrpo2021-uni",
    po: {
      name: "PO 2022",
      from: "WS 2022/23",
      until: "2029-09-30",
      sources: [FESA_2022("§ 15 S. 2", "S. 802"), FESA_2025("§ 15 S. 3", "S. 72")],
    },
    allExamsBy: allExamsBy(10, FESA_2022("§ 11", "S. 802")),
    trackChoice: recognitionChoice(FESA_2022("§ 12", "S. 802"), PLAN_FESA_2022("Studienverlauf", "PDF-S. 6 f.")),
    thesis: thesisAfter("Module 1, 2 und 7 bestanden", null, FESA_2022("§ 10", "S. 802")),
    abroadApplication: erasmus(1, THIRD, PLAN_FESA_2022("Studienverlauf", "PDF-S. 6")),
    grade: { wording: FESA_GRADE, decimals: 1, cut: true, sources: [FESA_2022("§ 13", "S. 802")] },
    additional: upTo30(FESA_2022("§ 3 Abs. 3", "S. 799")),
  },
  sfse2025("ma-schulforschung-und-schulentwicklung-po2025", 8, erasmus(1, THIRD, MHB_SFSE(ABROAD, "PDF-S. 5"))),
  sfse2025(
    "ma-schulforschung-und-schulentwicklung-teilzeit-po2025",
    16,
    erasmus(3, THIRD_YEAR, MHB_SFSE("Vollzeit- und Teilzeitstudium", "PDF-S. 7")),
  ),
  sfse2012(
    "ma-schulforschung-und-schulentwicklung-po2012",
    3,
    "PDF-S. 9",
    erasmus(1, THIRD, MHB_SFSE_2012(ABROAD, "PDF-S. 5")),
  ),
  sfse2012(
    "ma-schulforschung-und-schulentwicklung-teilzeit-po2012",
    5,
    "PDF-S. 10",
    erasmus(3, THIRD_YEAR, MHB_SFSE_2012(ABROAD, "PDF-S. 6")),
  ),
];
