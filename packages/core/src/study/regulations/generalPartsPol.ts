/**
 * The exam rules of the Institut für Politikwissenschaft's own general parts for its B.A. Hauptfach and Nebenfach, from WS 2019/20
 * (AmtlBek 2019 Nr. 10, S. 282-302) and from WS 2018/19 (AmtlBek 2018 Nr. 9, S. 349-369), which students who began before
 * WS 2024/25 keep until 30.09.2029. The two read alike but for § 26 Abs. 1: under the AT 2018 a module exam of several parts passes
 * on its Modulnote alone. Each with its paragraph and the page it stands on (read 13. and 14.12.2026); what the AT doesn't say is
 * null, never a Rahmenordnung's value: no Überdenkung, no deadline for a Nachteilsausgleich, no grace period for retakes. The
 * Orientierungsprüfung's exams have one retake only (§ 9), which the programmes' rules hold (`orientationRetake`), and the
 * Zwischenprüfung's their own deadline (§ 13), which the parts' catalogs note.
 */
import type { ExamProcedure, RuleSource } from "./types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const polBa = (ref: string, page: string): RuleSource => ({
  doc: "AT B.A. Politikwissenschaft 2019",
  ref,
  page,
  kind: "ordinance",
  url: `${AMTLBEK}2019/`,
});
const polBa2018 = (ref: string, page: string): RuleSource => ({
  doc: "AT B.A. Politikwissenschaft 2018",
  ref,
  page,
  kind: "ordinance",
  url: `${AMTLBEK}2018/`,
});

export const POL_GENERAL_PARTS: readonly ExamProcedure[] = [
  {
    id: "pol-ba2019",
    name: "AT B.A. Politikwissenschaft 2019",
    withdrawal: {
      writtenWorkingDays: 1,
      oralWorkingDays: 3,
      saturdayCounts: false,
      sources: [polBa("§ 33 Abs. 1 S. 3 und 4", "S. 300")],
    },
    illness: { sources: [polBa("§ 33 Abs. 2", "S. 300")], certificate: null },
    noShow: { sources: [polBa("§ 33 Abs. 1 und 3", "S. 299 f.")] },
    retake: {
      maxAttempts: 3,
      // "in dem auf die nicht bestandene Prüfung folgenden Semester, spätestens jedoch in dem darauf folgenden Semester".
      withinSemesters: [2, 2],
      fromPrevious: true,
      graceWeeks: null,
      passedRepeatable: false,
      sources: [polBa("§ 27 Abs. 1, 2 und 6", "S. 297 f.")],
    },
    passing: {
      passedUpTo: 4,
      averageDecimals: 2,
      averageCut: true,
      sources: [polBa("§ 22 Abs. 3 S. 2, § 26 Abs. 1, § 29 Abs. 2", "S. 294, 296, 298")],
    },
    inspection: { withinWeeks: 4, sources: [polBa("§ 36 Abs. 2", "S. 302")] },
    reconsideration: null,
    disadvantage: { weeksBefore: null, sources: [polBa("§ 18 Abs. 4", "S. 292")] },
  },
  {
    id: "pol-ba2018",
    name: "AT B.A. Politikwissenschaft 2018",
    withdrawal: {
      writtenWorkingDays: 1,
      oralWorkingDays: 3,
      saturdayCounts: false,
      sources: [polBa2018("§ 33 Abs. 1 S. 3 und 4", "S. 367")],
    },
    illness: { sources: [polBa2018("§ 33 Abs. 2", "S. 367")], certificate: null },
    noShow: { sources: [polBa2018("§ 33 Abs. 1 und 3", "S. 367")] },
    retake: {
      maxAttempts: 3,
      // "in dem auf die nicht bestandene Prüfung folgenden Semester, spätestens jedoch in dem darauf folgenden Semester".
      withinSemesters: [2, 2],
      fromPrevious: true,
      graceWeeks: null,
      passedRepeatable: false,
      sources: [polBa2018("§ 27 Abs. 1, 2 und 6", "S. 364 f.")],
    },
    passing: {
      passedUpTo: 4,
      averageDecimals: 2,
      averageCut: true,
      sources: [polBa2018("§ 22 Abs. 3 S. 2, § 26 Abs. 1, § 29 Abs. 2", "S. 361, 363 f., 365")],
    },
    inspection: { withinWeeks: 4, sources: [polBa2018("§ 36 Abs. 2", "S. 369")] },
    reconsideration: null,
    disadvantage: { weeksBefore: null, sources: [polBa2018("§ 18 Abs. 4", "S. 359")] },
  },
];
