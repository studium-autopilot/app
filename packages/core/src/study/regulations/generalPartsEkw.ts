/**
 * The B.A. Empirische Kulturwissenschaft's own ordinance of 2018 (the Institut's Lesefassung of the base PO with every amendment,
 * the 5th in AmtlBek 2018 Nr. 7 S. 238-241), which its Hauptfach and Nebenfach keep until 30.09.2028. One retake only, by the
 * following semester, and after a failed written retake an oral Nachprüfung graded only 4,0 or 5,0 (§ 12 Abs. 1 S. 5); an
 * inspection within a year, not weeks; no Überdenkung, no time for a Nachteilsausgleich. § 10 Abs. 1 lets a
 * student withdraw from a written exam until the papers are handed out; the handbooks' notes (HF S. 10, NF S. 10) close the
 * electronic withdrawal one day before, and the app shows that earlier day, so a student who keeps to it is never late.
 */
import type { ExamProcedure, RuleSource } from "./types";

const LESEFASSUNG =
  "https://uni-tuebingen.de/fakultaeten/wirtschafts-und-sozialwissenschaftliche-fakultaet/faecher/fachbereich-sozialwissenschaften/empirische-kulturwissenschaft/studium/bachelor-hauptfach/studienaufbau-hauptfach-ekw/";
const AMTLBEK_2018 =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/2018/";

const po = (ref: string, page: string): RuleSource => ({
  doc: "PO B.A. Empirische Kulturwissenschaft 2018 (Lesefassung)",
  ref,
  page,
  kind: "ordinance",
  url: LESEFASSUNG,
});
const a18 = (ref: string, page: string): RuleSource => ({
  doc: "Fünfte Änderung PO B.A. EKW 2018",
  ref,
  page,
  kind: "ordinance",
  url: AMTLBEK_2018,
});
const MHB: RuleSource = {
  doc: "Modulhandbuch Bachelor Hauptfach EKW, PO 2018",
  ref: "3. Praktische Hinweise",
  page: "S. 10",
  kind: "handbook",
  url: LESEFASSUNG,
};

export const EKW_BA_2018: ExamProcedure = {
  id: "ekw-ba2018",
  name: "PO B.A. Empirische Kulturwissenschaft 2018",
  withdrawal: {
    writtenWorkingDays: 1,
    oralWorkingDays: 3,
    saturdayCounts: false,
    sources: [po("§ 10 Abs. 1 S. 3 und 4", "S. 8"), MHB],
  },
  illness: { sources: [po("§ 10 Abs. 2", "S. 9")], certificate: null },
  noShow: { sources: [po("§ 10 Abs. 1 S. 1 und 2, Abs. 3", "S. 8 f.")] },
  retake: {
    maxAttempts: 2,
    withinSemesters: [1],
    graceWeeks: null,
    passedRepeatable: false,
    sources: [po("§ 12 Abs. 1 bis 3", "S. 9 f.")],
  },
  passing: {
    passedUpTo: 4,
    averageDecimals: 1,
    averageCut: true,
    sources: [a18("Art. 1 (§ 9 Abs. 2, § 11 Abs. 1)", "S. 238")],
  },
  inspection: { withinWeeks: null, sources: [po("§ 16 Abs. 1", "S. 11")] },
  reconsideration: null,
  disadvantage: { weeksBefore: null, sources: [po("§ 7 Abs. 2", "S. 6 f.")] },
};
