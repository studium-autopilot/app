/**
 * The B.A. Soziologie's own general part of 2018 (AmtlBek 2018 Nr. 7, S. 265-286), which its Hauptfach and Nebenfach of 2018 keep
 * until 30.09.2028: withdrawal up to the working day before a written exam and the sixth before an oral one, two retakes, the
 * first by the second semester after the failed exam, the second by the second semester after the one the first was due in
 * (§ 24 (2)), so by the fourth after the failed exam, as the BRPO counts; no time for a Nachteilsausgleich.
 */
import type { ExamProcedure, RuleSource } from "./types";

const AMTLBEK_2018 =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/2018/";

const atSoz = (ref: string, page: string): RuleSource => ({
  doc: "AT B.A. Soziologie 2018",
  ref,
  page,
  kind: "ordinance",
  url: AMTLBEK_2018,
});

export const SOZ_BA_2018: ExamProcedure = {
  id: "soz-ba2018",
  name: "AT B.A. Soziologie 2018",
  withdrawal: {
    writtenWorkingDays: 1,
    oralWorkingDays: 6,
    saturdayCounts: false,
    sources: [atSoz("§ 20 Abs. 2", "S. 276")],
  },
  illness: { sources: [atSoz("§ 20 Abs. 3", "S. 276")], certificate: null },
  noShow: { sources: [atSoz("§ 20 Abs. 1", "S. 276")] },
  retake: {
    maxAttempts: 3,
    withinSemesters: [2, 4],
    graceWeeks: null,
    passedRepeatable: false,
    sources: [atSoz("§ 24 Abs. 1, 2 und 6", "S. 278 f.")],
  },
  passing: {
    passedUpTo: 4,
    averageDecimals: 2,
    averageCut: true,
    sources: [atSoz("§ 17 Abs. 3 S. 2, § 19 Abs. 1", "S. 275 f.")],
  },
  inspection: { withinWeeks: 4, sources: [atSoz("§ 23 Abs. 2", "S. 278")] },
  reconsideration: null,
  disadvantage: { weeksBefore: null, sources: [atSoz("§ 16", "S. 274")] },
};
