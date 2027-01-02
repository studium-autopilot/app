/**
 * The B.Sc. Sportwissenschaft's own general part of 2018 (AmtlBek 2018 Nr. 16, S. 614-633), which its PO 2018 students keep until
 * 31.03.2031: withdrawal up to the fifth working day before a written or an oral exam, each retake by the second semester after
 * the failed exam, no Überdenkung, no grace weeks, no time for a Nachteilsausgleich. The Orientierungsprüfung's one retake and the
 * modules of other programmes stand in the programmes' rules (`orientationRetake`, `importedExams`).
 */
import type { ExamProcedure, RuleSource } from "./types";

const AMTLBEK_2018 =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/2018/";

export const atSport = (ref: string, page: string): RuleSource => ({
  doc: "AT B.Sc. Sportwissenschaft 2018",
  ref,
  page,
  kind: "ordinance",
  url: AMTLBEK_2018,
});

export const SPORT_BSC_2018: ExamProcedure = {
  id: "at-sport-bsc-2018",
  name: "AT B.Sc. Sportwissenschaft 2018",
  withdrawal: {
    writtenWorkingDays: 5,
    oralWorkingDays: 5,
    saturdayCounts: false,
    sources: [atSport("§ 27 Abs. 1 S. 3 und 4", "S. 630")],
  },
  illness: { sources: [atSport("§ 27 Abs. 2", "S. 630")], certificate: null },
  noShow: { sources: [atSport("§ 27 Abs. 1 und 3", "S. 630 f.")] },
  retake: {
    maxAttempts: 3,
    withinSemesters: [2, 2],
    graceWeeks: null,
    passedRepeatable: false,
    sources: [atSport("§ 21 Abs. 1, 2 und 6", "S. 627 f.")],
  },
  passing: {
    passedUpTo: 4,
    averageDecimals: 2,
    averageCut: true,
    sources: [atSport("§ 16 Abs. 3 S. 2, § 20 Abs. 1", "S. 624, 627")],
  },
  inspection: { withinWeeks: 4, sources: [atSport("§ 30 Abs. 2", "S. 632")] },
  reconsideration: null,
  disadvantage: { weeksBefore: null, sources: [atSport("§ 12 Abs. 4", "S. 622")] },
};
