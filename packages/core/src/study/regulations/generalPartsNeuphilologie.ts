/**
 * The exam rules of the Fachbereich Neuphilologie's B.A. general part of 2017 (AmtlBek 2017 Nr. 7, S. 175-196), which its B.A.
 * Haupt- and Nebenfächer of the older POs follow (§ 3 Abs. 1). Each with its paragraph and the page it stands on (read
 * 13.12.2026); what the AT doesn't say is null, never a Rahmenordnung's value: no Überdenkung, no deadline for a
 * Nachteilsausgleich, no grace period for retakes.
 */
import { clBa } from "./generalPartBuilders";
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

/**
 * Two retakes, each by the semester after next counted from the first failure ("spätestens jedoch in dem übernächsten Semester
 * nach der erstmals nicht bestandenen Prüfung"), one working day's withdrawal before a written exam and three before an oral one.
 */
const NEUPHIL_BA_2017: ExamProcedure = {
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
};

export const NEUPHILOLOGIE_GENERAL_PARTS: readonly ExamProcedure[] = [
  NEUPHIL_BA_2017,
  // The Nebenfach Computerlinguistik: § 33 Abs. 5 sends the withdrawal from an exam imported from another programme to that
  // programme's rules, and ISCL-BA-01, -04 and -05 are the B.A. Computerlinguistik's, which asks for ten working days. Whether the
  // Nebenfach imports them no text settles, so the earlier day stands as unconfirmed and no exam gets a last day.
  {
    ...NEUPHIL_BA_2017,
    id: "at-neuphil-ba-2017-computerlinguistik",
    withdrawal: {
      writtenWorkingDays: 10,
      oralWorkingDays: 10,
      saturdayCounts: false,
      unconfirmed: true,
      sources: [neuphilBa("§ 33 Abs. 1 und 5", "S. 193 f."), clBa("§ 33 Abs. 1 S. 3 und 4", "S. 491 f.")],
    },
  },
];
