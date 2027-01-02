/**
 * The exam rules of the Fachbereich Geschichtswissenschaft's own general parts of 2012: the B.A.'s (AmtlBek 2012 Nr. 13,
 * S. 541-560), which its BT of 2012 as amended 2018 keeps until 31.03.2029, and the M.A.'s (AmtlBek 2012 Nr. 15, S. 1008-1024),
 * which its BT of 2018 keeps as long. Each with its paragraph and the page it stands on (read 13.12.2026 and 02.01.2027); what the AT doesn't say is null, never a Rahmenordnung's value: no Überdenkung, no deadline for a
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
const geschichteMa = (ref: string, page: string): RuleSource => ({
  ...geschichteBa(ref, page),
  doc: "AT M.A. Geschichtswissenschaft 2012",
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
      // parts' catalogs say in a gap.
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
  {
    id: "geschichte-ma2012",
    name: "AT M.A. Geschichtswissenschaft 2012",
    withdrawal: {
      writtenWorkingDays: 1,
      oralWorkingDays: 3,
      saturdayCounts: false,
      sources: [geschichteMa("§ 25 Abs. 1 S. 3 und 4", "S. 1021")],
    },
    illness: { sources: [geschichteMa("§ 25 Abs. 2", "S. 1021 f.")], certificate: null },
    noShow: { sources: [geschichteMa("§ 25 Abs. 1 und 3", "S. 1021 f.")] },
    retake: {
      // Two retakes, worded as in the B.A.'s. The thesis and the final oral exam have one only (§ 20 Abs. 1 and 3), which the
      // catalog notes.
      maxAttempts: 3,
      withinSemesters: [2, 2],
      fromPrevious: true,
      graceWeeks: null,
      passedRepeatable: false,
      sources: [geschichteMa("§ 19 Abs. 1, 2 und 6", "S. 1019 f.")],
    },
    passing: {
      passedUpTo: 4,
      averageDecimals: 2,
      averageCut: true,
      sources: [geschichteMa("§ 14 Abs. 3 S. 2, § 18 Abs. 1, § 21 Abs. 2", "S. 1016, 1018, 1020")],
    },
    inspection: { withinWeeks: 4, sources: [geschichteMa("§ 28 Abs. 2", "S. 1023")] },
    reconsideration: null,
    disadvantage: { weeksBefore: null, sources: [geschichteMa("§ 10 Abs. 4", "S. 1014")] },
  },
];
