/**
 * The exam rules of the religious studies degrees with an ordinance of their own: the B.A. Katholische Theologie (2015), the
 * Magister Theologiae (2015, amended 2016 and 2021), the Theologische Hauptprüfung under the diocese's ordinance, which copies the
 * Magister's numbers but has its own offices decide, and the M.A. Islamische Praktische Theologie (2018). Twelve working days to
 * withdraw from a Klausur and four from an oral exam, and each retake already in the next semester, are the Catholic degrees' own.
 * What an ordinance doesn't say is null, never a Rahmenordnung's value (read 02.01.2027).
 */
import { ZITH_CERTIFICATE, ZITH_MODULPRUEFUNGEN } from "./generalPartBuilders";
import { iptAt, kathBaAt, kirchlich, magister, magister2016 } from "./theologySources";
import type { ExamProcedure, RuleSource } from "./types";

/** What the three Catholic ordinances share, each with its own paragraphs. */
function catholic(
  id: string,
  name: string,
  sources: Readonly<
    Record<"withdrawal" | "illness" | "noShow" | "retake" | "passing" | "inspection" | "disadvantage", RuleSource[]>
  >,
): ExamProcedure {
  return {
    id,
    name,
    withdrawal: { writtenWorkingDays: 12, oralWorkingDays: 4, saturdayCounts: false, sources: sources.withdrawal },
    illness: { certificate: null, sources: sources.illness },
    noShow: { sources: sources.noShow },
    // "spätestens im Rahmen der Prüfungstermine des jeweils folgenden Semesters".
    retake: {
      maxAttempts: 3,
      withinSemesters: [1, 1],
      fromPrevious: true,
      graceWeeks: null,
      passedRepeatable: false,
      sources: sources.retake,
    },
    passing: { passedUpTo: 4, averageDecimals: 1, averageCut: true, sources: sources.passing },
    inspection: { withinWeeks: 4, sources: sources.inspection },
    reconsideration: null,
    disadvantage: { weeksBefore: null, sources: sources.disadvantage },
  };
}

export const THEOLOGY_GENERAL_PARTS: readonly ExamProcedure[] = [
  catholic("kaththeol-ba2015", "AT B.A. Katholische Theologie 2015", {
    withdrawal: [kathBaAt("§ 21 Abs. 1", "S. 616")],
    illness: [kathBaAt("§ 21 Abs. 3", "S. 617")],
    noShow: [kathBaAt("§ 21 Abs. 2 und 4", "S. 616 f.")],
    retake: [kathBaAt("§ 25 Abs. 1, 2 und 6", "S. 619 f.")],
    passing: [kathBaAt("§ 17 Abs. 1, § 20 Abs. 2", "S. 611, 616")],
    inspection: [kathBaAt("§ 33 Abs. 2", "S. 623")],
    disadvantage: [kathBaAt("§ 18 Abs. 4", "S. 612")],
  }),
  catholic("kaththeol-mag2015", "PO Magister theologiae 2015", {
    withdrawal: [magister2016("Art. 1 Nr. 5 (§ 17 Abs. 1)", "S. 746 f.")],
    illness: [magister("§ 17 Abs. 3", "S. 644")],
    noShow: [magister("§ 17 Abs. 2 und 4", "S. 644")],
    retake: [magister("§ 19 Abs. 1 bis 3", "S. 645")],
    passing: [magister("§ 16 Abs. 2, § 18 Abs. 1", "S. 643, 645")],
    inspection: [magister("§ 23 Abs. 2", "S. 647")],
    disadvantage: [magister("§ 17 Abs. 3", "S. 644")],
  }),
  catholic("kaththeol-kirche2015", "Ordnung des Kirchlichen Abschlusses", {
    withdrawal: [kirchlich("§ 17 Abs. 1", "S. 19")],
    illness: [kirchlich("§ 17 Abs. 3", "S. 19")],
    noShow: [kirchlich("§ 17 Abs. 2 und 4", "S. 19 f.")],
    retake: [kirchlich("§ 19 Abs. 1 bis 3", "S. 21")],
    passing: [kirchlich("§ 16 Abs. 2, § 18 Abs. 1", "S. 18, 20")],
    inspection: [kirchlich("§ 23 Abs. 2", "S. 23")],
    disadvantage: [kirchlich("§ 17 Abs. 3", "S. 19")],
  }),
  {
    id: "ipt-ma2018",
    name: "AT M.A. Islamische Praktische Theologie 2018",
    // The Zentrum's page on Modulprüfungen names the same days for this M.A.
    withdrawal: {
      writtenWorkingDays: 1,
      oralWorkingDays: 3,
      saturdayCounts: false,
      sources: [iptAt("§ 25 Abs. 1 S. 3 und 4", "S. 973"), ZITH_MODULPRUEFUNGEN],
    },
    illness: { certificate: ZITH_CERTIFICATE, sources: [iptAt("§ 25 Abs. 2", "S. 973")] },
    noShow: { sources: [iptAt("§ 25 Abs. 1 und 3", "S. 973")] },
    // "spätestens jedoch im übernächsten Semester nach der erstmals nicht bestandenen Prüfung", for both retakes.
    retake: {
      maxAttempts: 3,
      withinSemesters: [2, 2],
      graceWeeks: null,
      passedRepeatable: false,
      sources: [iptAt("§ 19 Abs. 1, 2 und 6", "S. 970 f.")],
    },
    passing: {
      passedUpTo: 4,
      averageDecimals: 2,
      averageCut: true,
      sources: [iptAt("§ 14 Abs. 3, § 18 Abs. 1", "S. 967, 969")],
    },
    inspection: { withinWeeks: 4, sources: [iptAt("§ 28 Abs. 2", "S. 975")] },
    reconsideration: null,
    disadvantage: { weeksBefore: null, sources: [iptAt("§ 10 Abs. 4", "S. 964")] },
  },
];
