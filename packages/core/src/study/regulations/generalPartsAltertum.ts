/**
 * The exam rules of the Fachbereich Altertums- und Kunstwissenschaften's own general parts: the B.A.'s of 2012 (AmtlBek 2012 Nr. 15,
 * S. 987-1007, as amended by AmtlBek 2020 Nr. 1, S. 10-12), which Griechisch, Latein, Kunstgeschichte, Musikwissenschaft and
 * Klassische Archäologie follow, and the M.A.'s of 2013, which the M.A. Musikwissenschaft still follows. Each with its paragraph and the page it stands on (read 13.12.2026); what the AT doesn't say is
 * null, never a Rahmenordnung's value: no Überdenkung, no deadline for a Nachteilsausgleich, no grace period for retakes.
 */
import type { ExamProcedure, OrientationRetake, RuleSource } from "./types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const aku = (ref: string, page: string): RuleSource => ({
  doc: "AT B.A. Altertums- und Kunstwissenschaften 2012",
  ref,
  page,
  kind: "ordinance",
  url: `${AMTLBEK}2012/`,
});
const akuAmendment = (ref: string, page: string): RuleSource => ({
  doc: "AT B.A. Altertums- und Kunstwissenschaften, Erste Änderungssatzung 2020",
  ref,
  page,
  kind: "ordinance",
  url: `${AMTLBEK}2020/`,
});

/** AT § 9 S. 2: an exam of the Orientierungsprüfung can be repeated once, "im darauf folgenden Semester". */
export const akuOrientationRetake = (modules: readonly string[], subject: RuleSource): OrientationRetake => ({
  modules,
  maxAttempts: 2,
  withinSemesters: [1],
  graceWeeks: null,
  passedRepeatable: false,
  sources: [aku("§ 9 S. 2", "S. 993"), subject],
});
const akuMa = (ref: string, page: string): RuleSource => ({
  doc: "AT M.A. Altertums- und Kunstwissenschaften 2013",
  ref,
  page,
  kind: "ordinance",
  url: `${AMTLBEK}2013/`,
});
const akuMaAmendment = (ref: string, page: string): RuleSource => ({
  doc: "AT M.A. Altertums- und Kunstwissenschaften, Änderungssatzung 2019",
  ref,
  page,
  kind: "ordinance",
  url: `${AMTLBEK}2020/`,
});

export const ALTERTUM_GENERAL_PARTS: readonly ExamProcedure[] = [
  {
    id: "aku-ba2012",
    name: "AT B.A. Altertums- und Kunstwissenschaften 2012",
    withdrawal: {
      writtenWorkingDays: 1,
      oralWorkingDays: 3,
      saturdayCounts: false,
      sources: [aku("§ 33 Abs. 1 S. 3 und 4", "S. 1004")],
    },
    illness: { sources: [aku("§ 33 Abs. 2", "S. 1004")], certificate: null },
    noShow: { sources: [aku("§ 33 Abs. 1 und 3", "S. 1004 f.")] },
    retake: {
      maxAttempts: 3,
      // "in dem auf die nicht bestandene Prüfung folgenden Semester, spätestens jedoch in dem darauf folgenden Semester".
      withinSemesters: [2, 2],
      fromPrevious: true,
      graceWeeks: null,
      passedRepeatable: false,
      sources: [aku("§ 27 Abs. 1, 2 und 6", "S. 1002")],
    },
    // Since the amendment a module exam of several parts passes only when each part passes (§ 26 Abs. 1 S. 1).
    passing: {
      passedUpTo: 4,
      averageDecimals: 2,
      averageCut: true,
      sources: [
        aku("§ 22 Abs. 3 S. 2, § 29 Abs. 2", "S. 999, 1003"),
        akuAmendment("Art. 2 Nr. 1 (§ 26 Abs. 1 S. 1)", "S. 11"),
      ],
    },
    inspection: { withinWeeks: 4, sources: [aku("§ 36 Abs. 2", "S. 1006")] },
    reconsideration: null,
    disadvantage: { weeksBefore: null, sources: [aku("§ 18 Abs. 4", "S. 996 f.")] },
  },
  {
    id: "aku-ma2013",
    name: "AT M.A. Altertums- und Kunstwissenschaften 2013",
    withdrawal: {
      writtenWorkingDays: 1,
      oralWorkingDays: 1,
      saturdayCounts: false,
      sources: [akuMa("§ 25 Abs. 1 S. 3 und 4", "S. 157")],
    },
    illness: { sources: [akuMa("§ 25 Abs. 2", "S. 157")], certificate: null },
    noShow: { sources: [akuMa("§ 25 Abs. 1 und 3", "S. 157")] },
    retake: {
      maxAttempts: 3,
      // The B.A.'s rule word for word.
      withinSemesters: [2, 2],
      fromPrevious: true,
      graceWeeks: null,
      passedRepeatable: false,
      sources: [akuMa("§ 19 Abs. 1, 2 und 6", "S. 154 f.")],
    },
    passing: {
      passedUpTo: 4,
      averageDecimals: 2,
      averageCut: true,
      sources: [
        akuMa("§ 14 Abs. 3 S. 2, § 21 Abs. 2", "S. 151, 155"),
        akuMaAmendment("Art. 2 Nr. 1 (§ 18 Abs. 1 S. 1)", "S. 14"),
      ],
    },
    inspection: { withinWeeks: 4, sources: [akuMa("§ 28 Abs. 2", "S. 159")] },
    reconsideration: null,
    disadvantage: { weeksBefore: null, sources: [akuMa("§ 10 Abs. 4", "S. 149")] },
  },
];
