/**
 * The exam rules of the B.A. Ur- und Frühgeschichtliche Archäologie und Archäologie des Mittelalters' own general part of 2012
 * (AmtlBek 2012 Nr. 14, S. 929-949, as amended by AmtlBek 2020 Nr. 28, S. 789-791 from WS 2021/22). Each with its paragraph and
 * the page it stands on (read 13.12.2026); what the AT doesn't say is null, never a Rahmenordnung's value: no Überdenkung, no
 * deadline for a Nachteilsausgleich, no grace period for retakes.
 */
import type { ExamProcedure, RuleSource } from "./types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const ufg = (ref: string, page: string): RuleSource => ({
  doc: "AT B.A. Ur- und Frühgeschichtliche Archäologie 2012",
  ref,
  page,
  kind: "ordinance",
  url: `${AMTLBEK}2012/`,
});
const ufgAmendment = (ref: string, page: string): RuleSource => ({
  doc: "AT B.A. Ur- und Frühgeschichtliche Archäologie, Erste Änderungssatzung 2020",
  ref,
  page,
  kind: "ordinance",
  url: `${AMTLBEK}2020/`,
});

export const UFG_GENERAL_PARTS: readonly ExamProcedure[] = [
  {
    id: "ufg-ba2012",
    name: "AT B.A. Ur- und Frühgeschichtliche Archäologie 2012",
    withdrawal: {
      writtenWorkingDays: 1,
      oralWorkingDays: 3,
      saturdayCounts: false,
      sources: [ufg("§ 33 Abs. 1 S. 3 und 4", "S. 946")],
    },
    illness: { sources: [ufg("§ 33 Abs. 2", "S. 946")], certificate: null },
    noShow: { sources: [ufg("§ 33 Abs. 1 und 3", "S. 946 f.")] },
    retake: {
      maxAttempts: 3,
      // "in dem auf die nicht bestandene Prüfung folgenden Semester, spätestens jedoch in dem darauf folgenden Semester".
      withinSemesters: [2, 2],
      fromPrevious: true,
      graceWeeks: null,
      passedRepeatable: false,
      sources: [ufg("§ 27 Abs. 1, 2 und 6", "S. 944")],
    },
    // Since the amendment a module exam of several graded parts passes only when each part passes (§ 26 Abs. 1 S. 1).
    passing: {
      passedUpTo: 4,
      averageDecimals: 2,
      averageCut: true,
      sources: [
        ufg("§ 22 Abs. 3 S. 2, § 29 Abs. 2", "S. 941, 945"),
        ufgAmendment("Art. 1 Nr. 2 (§ 26 Abs. 1 S. 1)", "S. 790"),
      ],
    },
    inspection: { withinWeeks: 4, sources: [ufg("§ 36 Abs. 2", "S. 948")] },
    reconsideration: null,
    disadvantage: { weeksBefore: null, sources: [ufg("§ 18 Abs. 4", "S. 938 f.")] },
  },
];
