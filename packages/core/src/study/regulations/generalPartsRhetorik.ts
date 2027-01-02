/**
 * Allgemeine Rhetorik's exam rules: where its B.A. and M.A. of PO 2023 and 2026 differ from the KRPO and MRPO 2021, and its own
 * general parts, the B.A.'s of 2012 and the M.A.'s of 2013, which the BTs of 2019 keep. Each with its paragraph and the page it
 * stands on (read 13.12.2026, the M.A.'s 02.01.2027).
 */
import type { ExamProcedure, RuleSource } from "./types";

const PHIL_ORDINANCES =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/iv-studierende/zentrales-pruefungsamt/geisteswissenschaftliche-faecher/pruefungsordnungen-und-modulhandbuecher/aktuell/";
const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";

/**
 * The Besondere Teile (PO 2023 and 2026, Hauptfach, Nebenfach and M.A.) move the Rahmenordnung's retake deadlines forward,
 * "abweichend von § 26 Abs. 2": the first retake by the first semester after the failed attempt, the second by the second.
 */
const RHETORIK_RETAKES: readonly RuleSource[] = [
  {
    doc: "BT Hauptfach Allgemeine Rhetorik 2026",
    ref: "§ 8",
    page: "S. 13",
    kind: "ordinance",
    url: `${AMTLBEK}2026/`,
  },
  {
    doc: "BT Nebenfach Allgemeine Rhetorik 2026",
    ref: "§ 7",
    page: "S. 17",
    kind: "ordinance",
    url: `${AMTLBEK}2026/`,
  },
  {
    doc: "BT Hauptfach Allgemeine Rhetorik 2023",
    ref: "§ 8",
    page: "S. 634",
    kind: "ordinance",
    url: `${AMTLBEK}2022/`,
  },
  {
    doc: "BT Nebenfach Allgemeine Rhetorik 2023",
    ref: "§ 6",
    page: "S. 696",
    kind: "ordinance",
    url: `${AMTLBEK}2022/`,
  },
];

const RHETORIK_MASTER_RETAKES: readonly RuleSource[] = [
  {
    doc: "BT M.A. Allgemeine Rhetorik 2026",
    ref: "§ 9",
    page: "S. 22 f.",
    kind: "ordinance",
    url: `${AMTLBEK}2026/`,
  },
  {
    doc: "BT M.A. Allgemeine Rhetorik 2022",
    ref: "§ 9",
    page: "S. 640",
    kind: "ordinance",
    url: `${AMTLBEK}2022/`,
  },
];

/** A Rahmenordnung's procedure (KRPO or MRPO 2021) with the retake deadlines of Rhetorik's B.A. or M.A. */
export function withRhetorikRetakes(general: ExamProcedure, degree: "ba" | "ma"): ExamProcedure {
  const own = degree === "ba" ? RHETORIK_RETAKES : RHETORIK_MASTER_RETAKES;
  return {
    ...general,
    retake: { ...general.retake, withinSemesters: [1, 2], sources: [...general.retake.sources, ...own] },
  };
}

/** Allgemeine Rhetorik's own AT for its B.A., AmtlBek 2012 Nr. 17 S. 1358-1380, kept by its BT of 2019. */
const rhetorikBa = (ref: string, page: string): RuleSource => ({
  doc: "AT B.A. Allgemeine Rhetorik 2012",
  ref,
  page,
  kind: "ordinance",
  url: PHIL_ORDINANCES,
});
/** Its own AT for its M.A., AmtlBek 2013 Nr. 4 S. 200-216, kept by its BT of 2019. */
const rhetorikMa = (ref: string, page: string): RuleSource => ({
  ...rhetorikBa(ref, page),
  doc: "AT M.A. Allgemeine Rhetorik 2013",
});

export const RHETORIK_GENERAL_PARTS: readonly ExamProcedure[] = [
  // Allgemeine Rhetorik's B.A. general part of 2012 (BT 2019): two retakes, each by the semester after next counted from the attempt
  // before it, one working day's withdrawal before a written exam and three before an oral one. The Orientierungsprüfung's exams have
  // one retake only (§ 9), which the part's catalog notes.
  {
    id: "rhetorik-ba2012",
    name: "AT B.A. Allgemeine Rhetorik 2012",
    withdrawal: {
      writtenWorkingDays: 1,
      oralWorkingDays: 3,
      saturdayCounts: false,
      sources: [rhetorikBa("§ 33 Abs. 1 S. 3 und 4", "S. 1377")],
    },
    illness: { sources: [rhetorikBa("§ 33 Abs. 2", "S. 1377")], certificate: null },
    noShow: { sources: [rhetorikBa("§ 33 Abs. 1 und 3", "S. 1377")] },
    retake: {
      maxAttempts: 3,
      // "in dem auf die nicht bestandene Prüfung folgenden Semester, spätestens jedoch in dem darauf folgenden Semester".
      withinSemesters: [2, 2],
      fromPrevious: true,
      graceWeeks: null,
      passedRepeatable: false,
      sources: [rhetorikBa("§ 27 Abs. 1, 2 und 6", "S. 1374 f.")],
    },
    passing: {
      passedUpTo: 4,
      averageDecimals: 2,
      averageCut: true,
      sources: [rhetorikBa("§ 22 Abs. 3 S. 2, § 26 Abs. 1, § 29 Abs. 2", "S. 1371, 1373, 1375")],
    },
    inspection: { withinWeeks: 4, sources: [rhetorikBa("§ 36 Abs. 2", "S. 1379")] },
    reconsideration: null,
    disadvantage: { weeksBefore: null, sources: [rhetorikBa("§ 18 Abs. 4", "S. 1368")] },
  },
  // The M.A.'s of 2013 says the same; the thesis and the final oral exam have one retake only (§ 20 Abs. 1 and 3), which the
  // catalog notes.
  {
    id: "rhetorik-ma2013",
    name: "AT M.A. Allgemeine Rhetorik 2013",
    withdrawal: {
      writtenWorkingDays: 1,
      oralWorkingDays: 3,
      saturdayCounts: false,
      sources: [rhetorikMa("§ 25 Abs. 1 S. 3 und 4", "S. 213")],
    },
    illness: { sources: [rhetorikMa("§ 25 Abs. 2", "S. 213 f.")], certificate: null },
    noShow: { sources: [rhetorikMa("§ 25 Abs. 1 und 3", "S. 213 f.")] },
    retake: {
      maxAttempts: 3,
      withinSemesters: [2, 2],
      fromPrevious: true,
      graceWeeks: null,
      passedRepeatable: false,
      sources: [rhetorikMa("§ 19 Abs. 1, 2 und 6", "S. 211 f.")],
    },
    passing: {
      passedUpTo: 4,
      averageDecimals: 2,
      averageCut: true,
      sources: [rhetorikMa("§ 14 Abs. 3 S. 2, § 18 Abs. 1, § 21 Abs. 2", "S. 208, 210, 212")],
    },
    inspection: { withinWeeks: 4, sources: [rhetorikMa("§ 28 Abs. 2", "S. 215")] },
    reconsideration: null,
    disadvantage: { weeksBefore: null, sources: [rhetorikMa("§ 10 Abs. 4", "S. 206")] },
  },
];
