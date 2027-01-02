/**
 * The exam rules of the Fachbereich Geschichtswissenschaft's own B.A. general part of 2012 (AmtlBek 2012 Nr. 13, S. 541-560),
 * which its BT of 2012 as amended 2018 keeps until 31.03.2029. Each with its paragraph and the page it stands on (read
 * 13.12.2026); what the AT doesn't say is null, never a Rahmenordnung's value: no Überdenkung, no deadline for a
 * Nachteilsausgleich, no grace period for retakes.
 */
import type { ExamProcedure, RuleSource } from "./types";

/** Where the examinations office publishes the Philosophische Fakultät's ordinances, the programmes' own general parts included. */
const PHIL_ORDINANCES =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/iv-studierende/zentrales-pruefungsamt/geisteswissenschaftliche-faecher/pruefungsordnungen-und-modulhandbuecher/aktuell/";
const geschichteBa = (ref: string, page: string): RuleSource => ({
  doc: "AT B.A. Geschichtswissenschaft 2012",
  ref,
  page,
  kind: "ordinance",
  url: PHIL_ORDINANCES,
});

export const GESCHICHTE_GENERAL_PARTS: readonly ExamProcedure[] = [
  {
    id: "geschichte-ba2012",
    name: "AT B.A. Geschichtswissenschaft 2012",
    withdrawal: {
      writtenWorkingDays: 1,
      oralWorkingDays: 3,
      saturdayCounts: false,
      sources: [geschichteBa("§ 33 Abs. 1 S. 3 und 4", "S. 558")],
    },
    illness: { sources: [geschichteBa("§ 33 Abs. 2", "S. 558")], certificate: null },
    noShow: { sources: [geschichteBa("§ 33 Abs. 1 und 3", "S. 558")] },
    retake: {
      // Two retakes. The exams of the Orientierungs- and Zwischenprüfung (GM_1 to GM_4) have one only (§§ 9 and 13), which the
      // programmes' rules hold (`orientationRetake`).
      maxAttempts: 3,
      // "in dem auf die nicht bestandene Prüfung folgenden Semester, spätestens jedoch in dem darauf folgenden Semester".
      withinSemesters: [2, 2],
      fromPrevious: true,
      graceWeeks: null,
      passedRepeatable: false,
      sources: [geschichteBa("§ 27 Abs. 1, 2 und 6", "S. 555 f.")],
    },
    passing: {
      passedUpTo: 4,
      averageDecimals: 2,
      averageCut: true,
      sources: [geschichteBa("§ 22 Abs. 3 S. 2, § 26 Abs. 1, § 29 Abs. 2", "S. 552, 555, 556 f.")],
    },
    inspection: { withinWeeks: 4, sources: [geschichteBa("§ 36 Abs. 2", "S. 560")] },
    reconsideration: null,
    disadvantage: { weeksBefore: null, sources: [geschichteBa("§ 18 Abs. 4", "S. 550")] },
  },
];
