/**
 * The Juristische Fakultät's own general part for the Bachelor-Nebenfach Rechtswissenschaft (AT 2020, AmtlBek 2020 Nr. 3, S. 38–53):
 * juristische Punkte, passed from 4, one retake by the semester after next, no Überdenkung, no Nachteilsausgleich deadline. None of
 * it comes from the KRPO, which governs the Hauptfach beside it.
 */
import type { ExamProcedure, RuleSource } from "./types";

export const AMTLBEK_2020 =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/2020/";

const at = (ref: string, page: string): RuleSource => ({
  doc: "AT Nebenfach Rechtswissenschaft 2020",
  ref,
  page,
  kind: "ordinance",
  url: AMTLBEK_2020,
});

export const JURA_NF_2020: ExamProcedure = {
  id: "jura-nf2020",
  name: "AT Nebenfach Rechtswissenschaft 2020",
  withdrawal: {
    writtenWorkingDays: 1,
    oralWorkingDays: 6,
    saturdayCounts: false,
    sources: [at("§ 27 Abs. 1 S. 3 und 4", "S. 50")],
  },
  illness: { sources: [at("§ 27 Abs. 2", "S. 50")], certificate: null },
  noShow: { sources: [at("§ 27 Abs. 1 S. 1 und 2, Abs. 3", "S. 50 f.")] },
  // "einmal wiederholt", "in dem auf die nicht bestandene Prüfung folgenden Semester, spätestens jedoch im übernächsten Semester",
  // else "nicht ausreichend (0 Punkte)"; a passed exam is never repeated.
  retake: {
    maxAttempts: 2,
    withinSemesters: [2],
    graceWeeks: null,
    passedRepeatable: false,
    sources: [at("§ 22 Abs. 1 S. 1, Abs. 2, Abs. 6", "S. 48 f.")],
  },
  passing: {
    passedFrom: 4,
    averageDecimals: 2,
    averageCut: true,
    sources: [at("§ 18 Abs. 2 und 3, § 21 Abs. 1", "S. 47 f.")],
  },
  inspection: { withinWeeks: 4, sources: [at("§ 30 Abs. 1", "S. 52")] },
  reconsideration: null,
  // § 14 (4): longer time or another form on application, with a medical certificate; § 28 (2): longer retake deadlines for a long
  // illness or a disability. Neither sets a time before the exam.
  disadvantage: { weeksBefore: null, sources: [at("§ 14 Abs. 4", "S. 44"), at("§ 28 Abs. 2", "S. 51")] },
};
