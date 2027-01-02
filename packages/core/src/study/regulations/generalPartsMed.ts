/**
 * The exam rules of the programmes with an Allgemeiner Teil of their own in the Medizinische Fakultät: B.Sc. and M.Sc. Molekulare
 * Medizin (2017) and B.Sc. Hebammenwissenschaft (2024 and 2020), and of the M.Sc. Pharmaceutical Sciences and Technologies (2013,
 * as amended in 2019). Each with its paragraph and page (read 02.01.2027); what an AT doesn't say is null, never a Rahmenordnung's
 * value.
 */
import { AT_HEB_2020, AT_HEB_2024, AT_MOLMED_BSC_2017, AT_MOLMED_MSC_2017, AT_PST_2019 } from "./programmes/medSources";
import type { ExamProcedure, IllnessRule, RuleSource } from "./types";

type Rule = "withdrawal" | "illness" | "noShow" | "retake" | "passing" | "inspection" | "disadvantage";
type Sources = Record<Rule, { sources: readonly RuleSource[] }>;

/** Each rule's paragraph and page in one document. */
function inDocument(doc: RuleSource, places: Record<Rule, readonly [string, string]>): Sources {
  const entry = (rule: Rule) => ({ sources: [{ ...doc, ref: places[rule][0], page: places[rule][1] }] });
  return {
    withdrawal: entry("withdrawal"),
    illness: entry("illness"),
    noShow: entry("noShow"),
    retake: entry("retake"),
    passing: entry("passing"),
    inspection: entry("inspection"),
    disadvantage: entry("disadvantage"),
  };
}

const PASSING = { passedUpTo: 4, averageDecimals: 2, averageCut: true } as const;

/** Molekulare Medizin and Pharmaceutical Sciences and Technologies: two retakes, no grace weeks, no Überdenkung, no deadline for a Nachteilsausgleich. */
function masterStyle(
  id: string,
  name: string,
  days: { written: number; oral: number },
  fromPrevious: boolean,
  from: Sources,
  certificate: IllnessRule["certificate"] = null,
): ExamProcedure {
  return {
    id,
    name,
    withdrawal: {
      writtenWorkingDays: days.written,
      oralWorkingDays: days.oral,
      saturdayCounts: false,
      ...from.withdrawal,
    },
    illness: { ...from.illness, certificate },
    noShow: from.noShow,
    retake: {
      maxAttempts: 3,
      withinSemesters: [2, 2],
      ...(fromPrevious ? { fromPrevious: true as const } : {}),
      graceWeeks: null,
      passedRepeatable: false,
      ...from.retake,
    },
    passing: { ...PASSING, ...from.passing },
    inspection: { withinWeeks: 4, ...from.inspection },
    reconsideration: null,
    disadvantage: { weeksBefore: null, ...from.disadvantage },
  };
}

/**
 * B.Sc. Hebammenwissenschaft. Its modules 6.1 and 7.1 hold the state exam, whose parts repeat once, on application and without a
 * deadline (§ 40), while every other exam has the Rahmenordnung's two retakes: the app can't tell the two apart, so the rule stands
 * in words and no retake gets a date. A practical exam's own last day to withdraw stands in its modules' assessment.
 */
function midwifery(
  id: string,
  name: string,
  oralWorkingDays: number,
  from: Sources,
  reconsideration: RuleSource,
): ExamProcedure {
  return {
    id,
    name,
    withdrawal: { writtenWorkingDays: 1, oralWorkingDays, saturdayCounts: false, ...from.withdrawal },
    illness: { ...from.illness, certificate: null },
    noShow: from.noShow,
    retake: {
      maxAttempts: 3,
      withinSemesters: [],
      wording:
        "1. Wiederholung spätestens im 2. Semester nach der Prüfung, die 2. im 4., sonst 5,0. Teile der staatlichen Prüfung (Module 6.1 und 7.1) nur einmal, auf Antrag",
      graceWeeks: 4,
      passedRepeatable: false,
      ...from.retake,
    },
    passing: { ...PASSING, ...from.passing },
    inspection: { withinWeeks: 4, ...from.inspection },
    reconsideration: { sources: [reconsideration] },
    disadvantage: { weeksBefore: 4, ...from.disadvantage },
  };
}

/**
 * The institute's page, for every exam of the Pharmazie: the certificate "routinemäßig drei Werktage nach dem Klausurtermin", other
 * periods announced in a course come first (read 02.01.2027).
 */
const PHARMACY_NEWS: RuleSource = {
  doc: "Website des Pharmazeutischen Instituts",
  ref: "Aktuelles",
  kind: "website",
  url: "https://uni-tuebingen.de/fakultaeten/mathematisch-naturwissenschaftliche-fakultaet/fachbereiche/pharmaziebiochemie/teilbereich-pharmazie-pharmazeutisches-institut/aktuelles/",
};

export const MED_GENERAL_PARTS: readonly ExamProcedure[] = [
  masterStyle(
    "molekulare-medizin-bsc-at2017",
    "AT Molekulare Medizin B.Sc. 2017",
    { written: 5, oral: 5 },
    false,
    inDocument(AT_MOLMED_BSC_2017, {
      withdrawal: ["§ 27 Abs. 1 S. 3 und 4", "S. 236"],
      illness: ["§ 27 Abs. 2", "S. 236"],
      noShow: ["§ 27 Abs. 1 und 3", "S. 236"],
      retake: ["§ 21 Abs. 1 und 2", "S. 234"],
      passing: ["§ 16 Abs. 3, § 20 Abs. 1", "S. 230, 233"],
      inspection: ["§ 30 Abs. 2", "S. 238"],
      disadvantage: ["§ 12 Abs. 4", "S. 228"],
    }),
  ),
  masterStyle(
    "molekulare-medizin-msc-at2017",
    "AT Molekulare Medizin M.Sc. 2017",
    { written: 5, oral: 5 },
    false,
    inDocument(AT_MOLMED_MSC_2017, {
      withdrawal: ["§ 25 Abs. 1 S. 3 und 4", "S. 261"],
      illness: ["§ 25 Abs. 2", "S. 261"],
      noShow: ["§ 25 Abs. 1 und 3", "S. 261"],
      retake: ["§ 19 Abs. 1 und 2", "S. 258 f."],
      passing: ["§ 14 Abs. 3, § 18 Abs. 1", "S. 255, 258"],
      inspection: ["§ 28 Abs. 2", "S. 263"],
      disadvantage: ["§ 10 Abs. 4", "S. 253"],
    }),
  ),
  masterStyle(
    "pharmaceutical-sciences-msc-at2013",
    "AT Pharmaceutical Sciences and Technologies 2013",
    { written: 1, oral: 3 },
    true,
    inDocument(AT_PST_2019, {
      withdrawal: ["§ 25 Abs. 1 S. 3 und 4", "S. 16"],
      illness: ["§ 25 Abs. 2", "S. 16"],
      noShow: ["§ 25 Abs. 1 und 3", "S. 16"],
      retake: ["§ 19 Abs. 1 und 2", "S. 13"],
      passing: ["§ 14 Abs. 3, § 18 Abs. 1", "S. 10, 12"],
      inspection: ["§ 28 Abs. 2", "S. 18"],
      disadvantage: ["§ 10 Abs. 4", "S. 8"],
    }),
    { workingDays: 3, sources: [PHARMACY_NEWS] },
  ),
  midwifery(
    "hebammenwissenschaft-bsc-at2024",
    "AT Hebammenwissenschaft B.Sc. 2024",
    1,
    inDocument(AT_HEB_2024, {
      withdrawal: ["§ 23 Abs. 1", "S. 233"],
      illness: ["§ 23 Abs. 2 und 4", "S. 233 f."],
      noShow: ["§ 23 Abs. 3, § 24 Abs. 1", "S. 234"],
      retake: ["§ 27 Abs. 1, 2, 6 und 7, § 40", "S. 235 f., 242"],
      passing: ["§ 21 Abs. 3, § 22 Abs. 1", "S. 232 f."],
      inspection: ["§ 26 Abs. 2", "S. 235"],
      disadvantage: ["§ 20 Abs. 3", "S. 231"],
    }),
    { ...AT_HEB_2024, ref: "§ 21 Abs. 5", page: "S. 233" },
  ),
  midwifery(
    "hebammenwissenschaft-bsc-at2020",
    "AT Hebammenwissenschaft B.Sc. 2020",
    6,
    inDocument(AT_HEB_2020, {
      withdrawal: ["§ 23 Abs. 1", "S. 13"],
      illness: ["§ 23 Abs. 2 und 4", "S. 13"],
      noShow: ["§ 23 Abs. 3, § 24 Abs. 1", "S. 13 f."],
      retake: ["§ 27 Abs. 1, 2, 6 und 7, § 40", "S. 15 f., 21"],
      passing: ["§ 21 Abs. 3, § 22 Abs. 1", "S. 11 f."],
      inspection: ["§ 26 Abs. 2", "S. 15"],
      disadvantage: ["§ 20 Abs. 3", "S. 11"],
    }),
    { ...AT_HEB_2020, ref: "§ 21 Abs. 5", page: "S. 12" },
  ),
];
