/**
 * Allgemeine Rhetorik's exam rules: where its B.A. of PO 2023 and 2026 differs from the KRPO 2021, and its own B.A. general part of
 * 2012, which the BT of 2019 keeps. Each with its paragraph and the page it stands on (read 13.12.2026).
 */
import type { ExamProcedure, RuleSource } from "./types";

const PHIL_ORDINANCES =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/iv-studierende/zentrales-pruefungsamt/geisteswissenschaftliche-faecher/pruefungsordnungen-und-modulhandbuecher/aktuell/";
const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";

/**
 * The Besondere Teile (PO 2023 and 2026, Hauptfach and Nebenfach) move the KRPO's retake deadlines forward, "abweichend von § 26
 * Abs. 2": the first retake by the first semester after the failed attempt, the second by the second.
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

/** The KRPO 2021 procedure with Rhetorik's retake deadlines. */
export function withRhetorikRetakes(krpo: ExamProcedure): ExamProcedure {
  return {
    ...krpo,
    retake: { ...krpo.retake, withinSemesters: [1, 2], sources: [...krpo.retake.sources, ...RHETORIK_RETAKES] },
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

export const RHETORIK_GENERAL_PARTS: readonly ExamProcedure[] = [
  // Allgemeine Rhetorik's B.A. general part of 2012 (BT 2019): two retakes, each by the semester after next counted from the attempt
  // before it, one working day's withdrawal before a written exam and three before an oral one. The Orientierungsprüfung's exams have
  // one retake only (§ 9), which the programmes' rules hold (`orientationRetake`).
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
];
