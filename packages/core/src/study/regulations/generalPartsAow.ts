/**
 * The FB Asien- und Orientwissenschaften' B.A. general part without Flexibilitätsfenster (AmtlBek 2012 Nr. 15 S. 1088-1108, amended
 * AmtlBek 2019 Nr. 14 S. 374-376 for Koreanistik, Ethnologie and Indologie): three working days' withdrawal before an oral exam,
 * each retake by the semester after next counted from the failed one, no Überdenkung, no grace weeks, no deadline for a
 * Nachteilsausgleich. The Orientierungsprüfung's exams have one retake only (§ 9), which the
 * programmes' rules hold (`orientationRetake`).
 */
import type { ExamProcedure, RuleSource } from "./types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";

const at =
  (doc: string, url: string) =>
  (ref: string, page: string): RuleSource => ({ doc, ref, page, kind: "ordinance", url });
const aowBa = at("AT B.A. Asien- und Orientwissenschaften 2012", `${AMTLBEK}2012/`);
const aowBa2019 = at("AT B.A. Asien- und Orientwissenschaften, Änderung 2019", `${AMTLBEK}2019/`);

export const AOW_BA_2012: ExamProcedure = {
  id: "aow-ba2012",
  name: "AT B.A. Asien- und Orientwissenschaften 2012",
  withdrawal: {
    writtenWorkingDays: 1,
    oralWorkingDays: 3,
    saturdayCounts: false,
    sources: [aowBa("§ 33 Abs. 1 S. 3 und 4", "S. 1105")],
  },
  illness: { sources: [aowBa("§ 33 Abs. 2", "S. 1106")], certificate: null },
  noShow: { sources: [aowBa("§ 33 Abs. 1 und 3", "S. 1105 f.")] },
  retake: {
    maxAttempts: 3,
    withinSemesters: [2, 2],
    fromPrevious: true,
    graceWeeks: null,
    passedRepeatable: false,
    sources: [aowBa("§ 27 Abs. 1, 2 und 6", "S. 1103")],
  },
  passing: {
    passedUpTo: 4,
    averageDecimals: 2,
    averageCut: true,
    sources: [
      aowBa("§ 22 Abs. 3 S. 2, § 26 Abs. 1", "S. 1100, 1102"),
      aowBa2019("Art. 2 Nr. 1 (§ 26 Abs. 1 S. 1)", "S. 375"),
    ],
  },
  inspection: { withinWeeks: 4, sources: [aowBa("§ 36 Abs. 2", "S. 1107")] },
  reconsideration: null,
  disadvantage: { weeksBefore: null, sources: [aowBa("§ 18 Abs. 4", "S. 1097 f.")] },
};
