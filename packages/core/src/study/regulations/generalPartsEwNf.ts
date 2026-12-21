/**
 * The exam rules of the Nebenfach Erziehungswissenschaft's own general part of 2012 (AmtlBek 2012 Nr. 14, S. 753-768, as amended
 * by AmtlBek 2018 Nr. 17, S. 695-697 from WS 2018/19), which students who began before WS 2026/27 keep until 31.03.2030. Each with
 * its paragraph and the page it stands on (read 13.12.2026); what the AT doesn't say is null, never a Rahmenordnung's value: no
 * Überdenkung, no deadline for a Nachteilsausgleich, no grace period for retakes.
 */
import type { ExamProcedure, RuleSource } from "./types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const ewNf = (ref: string, page: string): RuleSource => ({
  doc: "AT B.A.-Nebenfach Erziehungswissenschaft 2012",
  ref,
  page,
  kind: "ordinance",
  url: `${AMTLBEK}2012/`,
});
const ewNf2018 = (ref: string, page: string): RuleSource => ({
  doc: "AT B.A.-Nebenfach Erziehungswissenschaft 2012, Änderung 2018",
  ref,
  page,
  kind: "ordinance",
  url: `${AMTLBEK}2018/`,
});

export const EW_NF_GENERAL_PARTS: readonly ExamProcedure[] = [
  {
    id: "ew-nf2012",
    name: "AT B.A.-Nebenfach Erziehungswissenschaft 2012",
    withdrawal: {
      writtenWorkingDays: 7,
      oralWorkingDays: 7,
      saturdayCounts: false,
      sources: [ewNf("§ 28 Abs. 1 S. 3 und 4", "S. 766")],
    },
    illness: { sources: [ewNf("§ 28 Abs. 2", "S. 766")], certificate: null },
    noShow: { sources: [ewNf("§ 28 Abs. 1 und 3", "S. 766")] },
    retake: {
      maxAttempts: 3,
      // "in dem auf die nicht bestandene Prüfung folgenden Semester, spätestens jedoch in dem darauf folgenden Semester".
      withinSemesters: [2, 2],
      fromPrevious: true,
      graceWeeks: null,
      passedRepeatable: false,
      sources: [ewNf("§ 23 Abs. 1, 2 und 6", "S. 764 f.")],
    },
    // A module exam of several parts passes only when each part does (§ 22 Abs. 1 as amended 2018).
    passing: {
      passedUpTo: 4,
      averageDecimals: 2,
      averageCut: true,
      sources: [ewNf("§ 19 Abs. 3 S. 2", "S. 762"), ewNf2018("Nr. 3 (§ 22 Abs. 1)", "S. 695")],
    },
    inspection: { withinWeeks: 4, sources: [ewNf("§ 31 Abs. 1", "S. 768")] },
    reconsideration: null,
    disadvantage: { weeksBefore: null, sources: [ewNf("§ 15 Abs. 4", "S. 760")] },
  },
];
