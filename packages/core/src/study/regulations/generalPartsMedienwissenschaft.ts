/**
 * The exam rules of the B.A. Medienwissenschaft's own general part of 2019 (AmtlBek 2019 Nr. 1, S. 4-24), which its students keep
 * until 30.09.2033 (BT HF 2026 § 15 S. 3, BT NF 2026 § 10 S. 3). Each with its paragraph and the page it stands on (read
 * 13.12.2026); what the AT doesn't say is null, never a Rahmenordnung's value.
 */
import type { ExamProcedure, RuleSource } from "./types";

const PHIL_ORDINANCES =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/iv-studierende/zentrales-pruefungsamt/geisteswissenschaftliche-faecher/pruefungsordnungen-und-modulhandbuecher/aktuell/";
const mewBa = (ref: string, page: string): RuleSource => ({
  doc: "AT B.A. Medienwissenschaft 2019",
  ref,
  page,
  kind: "ordinance",
  url: PHIL_ORDINANCES,
});

export const MEW_BA_GENERAL_PARTS: readonly ExamProcedure[] = [
  // Two retakes, each by the semester after next counted from the first failure, one working day's withdrawal before a written exam
  // and three before an oral one, no Überdenkung, no grace weeks, no deadline for a Nachteilsausgleich.
  {
    id: "at-mew-ba-2019",
    name: "AT B.A. Medienwissenschaft 2019",
    withdrawal: {
      writtenWorkingDays: 1,
      oralWorkingDays: 3,
      saturdayCounts: false,
      sources: [mewBa("§ 33 Abs. 1 S. 3 und 4", "S. 22")],
    },
    illness: { sources: [mewBa("§ 33 Abs. 2", "S. 22")], certificate: null },
    noShow: { sources: [mewBa("§ 33 Abs. 1 und 3", "S. 22")] },
    retake: {
      maxAttempts: 3,
      withinSemesters: [2, 2],
      graceWeeks: null,
      passedRepeatable: false,
      sources: [mewBa("§ 27 Abs. 1, 2 und 6", "S. 19")],
    },
    passing: {
      passedUpTo: 4,
      averageDecimals: 2,
      averageCut: true,
      sources: [mewBa("§ 22 Abs. 3 S. 2, § 26 Abs. 1, § 29 Abs. 2", "S. 16, 18, 20")],
    },
    inspection: { withinWeeks: 4, sources: [mewBa("§ 36 Abs. 2", "S. 24")] },
    reconsideration: null,
    disadvantage: { weeksBefore: null, sources: [mewBa("§ 18 Abs. 4", "S. 13")] },
  },
];
