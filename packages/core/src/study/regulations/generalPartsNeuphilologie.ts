/**
 * The exam rules of the Fachbereich Neuphilologie's B.A. general part of 2017 (AmtlBek 2017 Nr. 7, S. 175-196), which its B.A.
 * Haupt- and Nebenfächer of the older POs follow (§ 3 Abs. 1). Each with its paragraph and the page it stands on (read
 * 13.12.2026); what the AT doesn't say is null, never a Rahmenordnung's value: no Überdenkung, no deadline for a
 * Nachteilsausgleich, no grace period for retakes.
 */
import type { ExamProcedure, RuleSource } from "./types";

const PHIL_ORDINANCES =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/iv-studierende/zentrales-pruefungsamt/geisteswissenschaftliche-faecher/pruefungsordnungen-und-modulhandbuecher/aktuell/";
const neuphilBa = (ref: string, page: string): RuleSource => ({
  doc: "AT B.A. Neuphilologie 2017",
  ref,
  page,
  kind: "ordinance",
  url: PHIL_ORDINANCES,
});

export const NEUPHILOLOGIE_GENERAL_PARTS: readonly ExamProcedure[] = [
  // Two retakes, each by the semester after next counted from the first failure ("spätestens jedoch in dem übernächsten Semester
  // nach der erstmals nicht bestandenen Prüfung"), one working day's withdrawal before a written exam and three before an oral one.
  {
    id: "at-neuphil-ba-2017",
    name: "AT B.A. Neuphilologie 2017",
    withdrawal: {
      writtenWorkingDays: 1,
      oralWorkingDays: 3,
      saturdayCounts: false,
      sources: [neuphilBa("§ 33 Abs. 1 S. 3 und 4", "S. 193")],
    },
    illness: { sources: [neuphilBa("§ 33 Abs. 2", "S. 193")], certificate: null },
    noShow: { sources: [neuphilBa("§ 33 Abs. 1 und 3", "S. 193 f.")] },
    retake: {
      maxAttempts: 3,
      withinSemesters: [2, 2],
      graceWeeks: null,
      passedRepeatable: false,
      sources: [neuphilBa("§ 27 Abs. 1, 2 und 6", "S. 190 f.")],
    },
    passing: {
      passedUpTo: 4,
      averageDecimals: 2,
      averageCut: true,
      sources: [neuphilBa("§ 22 Abs. 3 S. 2, § 26 Abs. 1, § 29 Abs. 2", "S. 187, 190, 192")],
    },
    inspection: { withinWeeks: 4, sources: [neuphilBa("§ 36 Abs. 2", "S. 195")] },
    reconsideration: null,
    disadvantage: { weeksBefore: null, sources: [neuphilBa("§ 18 Abs. 4", "S. 185")] },
  },
];
