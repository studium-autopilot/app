/**
 * The exam rules of the education programmes' own general parts, which students under the older ordinances keep: the B.Sc.
 * Empirische Bildungsforschung und Pädagogische Psychologie (AmtlBek 2019 Nr. 9), the M.A. Bildung und Erziehung (AmtlBek 2017
 * Nr. 5) and the Institut für Erziehungswissenschaft's masters of 2012 (AmtlBek 2012 Nr. 9, the same text once per programme).
 * Each with its paragraph and page (read 02.01.2027); what the text doesn't say is null, never a Rahmenordnung's value: no
 * Überdenkung, no deadline for a Nachteilsausgleich, no grace period for retakes.
 */
import { AMTLBEK_2021, MRPO_PAGES, at, rahmenordnung } from "./generalPartBuilders";
import type { ExamProcedure, RuleSource } from "./types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";
const SFSE_PAGE: RuleSource = {
  doc: "Website des Studiengangs",
  ref: "Informationen für Studierende",
  kind: "website",
  url: "https://uni-tuebingen.de/fakultaeten/wirtschafts-und-sozialwissenschaftliche-fakultaet/faecher/fachbereich-sozialwissenschaften/erziehungswissenschaft/abteilungen/schulpaedagogik/masterstudiengang-schulforschung-und-schulentwicklung/informationen-fuer-studierende/",
};

type Source = (ref: string, page: string) => RuleSource;

/** What the three texts share: two retakes, the first by the second semester, 4,0 to pass, averages cut after two decimals, inspection in four weeks. */
function ownGeneralPart(
  id: string,
  name: string,
  days: Pick<ExamProcedure["withdrawal"], "writtenWorkingDays" | "oralWorkingDays" | "wording">,
  sources: Record<
    "withdrawal" | "illness" | "noShow" | "retake" | "passing" | "inspection" | "disadvantage",
    RuleSource[]
  >,
  retake: Pick<ExamProcedure["retake"], "withinSemesters" | "fromPrevious">,
): ExamProcedure {
  return {
    id,
    name,
    withdrawal: { ...days, saturdayCounts: false, sources: sources.withdrawal },
    illness: { sources: sources.illness, certificate: null },
    noShow: { sources: sources.noShow },
    retake: {
      maxAttempts: 3,
      ...retake,
      graceWeeks: null,
      passedRepeatable: false,
      sources: sources.retake,
    },
    passing: { passedUpTo: 4, averageDecimals: 2, averageCut: true, sources: sources.passing },
    inspection: { withinWeeks: 4, sources: sources.inspection },
    reconsideration: null,
    disadvantage: { weeksBefore: null, sources: sources.disadvantage },
  };
}

/** One programme's copy of the 2012 text, `pages` in the order of its paragraphs (§ 10, 14, 18, 19, 25, 28). */
function ifeMaster2012(id: string, name: string, pages: readonly [string, string, string, string, string, string]) {
  const source: Source = at(name, `${AMTLBEK}2012/`);
  const [p10, p14, p18, p19, p25, p28] = pages;
  return ownGeneralPart(
    id,
    name,
    {
      writtenWorkingDays: 7,
      oralWorkingDays: 7,
      // § 25 Abs. 5 leaves an exam of another programme to that programme's rules. Only the electives take any, and they get no
      // date: their catalog entries name no form of exam.
      wording:
        "Ohne Grund abmelden: schriftliche und mündliche Prüfungen bis 7 Werktage vorher, Samstage zählen nicht; für Prüfungen aus anderen Studiengängen gelten deren Fristen",
    },
    {
      withdrawal: [source("§ 25 Abs. 1 S. 3 und 4, Abs. 5", p25)],
      illness: [source("§ 25 Abs. 2", p25)],
      noShow: [source("§ 25 Abs. 1 S. 1, Abs. 3", p25)],
      // "in dem auf die nicht bestandene Prüfung folgenden Semester, spätestens jedoch in dem darauf folgenden Semester".
      retake: [source("§ 19 Abs. 1, 2 und 6", p19)],
      passing: [source("§ 14 Abs. 3 S. 2", p14), source("§ 18 Abs. 1", p18)],
      inspection: [source("§ 28 Abs. 2", p28)],
      disadvantage: [source("§ 10 Abs. 4", p10)],
    },
    { withinSemesters: [2, 2], fromPrevious: true },
  );
}

const ebpp: Source = at("AT B.Sc. Empirische Bildungsforschung und Pädagogische Psychologie 2019", `${AMTLBEK}2019/`);
const bildung: Source = at("AT M.A. Bildung und Erziehung 2017", `${AMTLBEK}2017/`);

/**
 * MRPO 2021 for Schulforschung und Schulentwicklung PO 2025, whose own page tells its students seven working days for written and
 * oral exams "laut Prüfungsordnung", while the MRPO they study under gives one and six. Too far apart to pick one: no exam gets a
 * date, and the rule names both.
 */
function schulforschungMaster(): ExamProcedure {
  const mrpo = rahmenordnung("mrpo2021-schulforschung", "MRPO 2021", MRPO_PAGES, null, AMTLBEK_2021);
  return {
    ...mrpo,
    withdrawal: {
      ...mrpo.withdrawal,
      unconfirmed: true,
      wording:
        "Ohne Grund abmelden: Die Ordnung nennt 1 Werktag vor schriftlichen und 6 vor mündlichen Prüfungen, die Seite des Studiengangs 7 Werktage vor beiden. Im Zweifel 7 Werktage vorher abmelden oder beim Prüfungsamt fragen; Samstage zählen nicht",
      sources: [...mrpo.withdrawal.sources, SFSE_PAGE],
    },
  };
}

export const EDUCATION_GENERAL_PARTS: readonly ExamProcedure[] = [
  ownGeneralPart(
    "ebpp-bsc2019",
    "AT B.Sc. Empirische Bildungsforschung und Pädagogische Psychologie 2019",
    { writtenWorkingDays: 1, oralWorkingDays: 6 },
    {
      withdrawal: [ebpp("§ 22 Abs. 2", "S. 265")],
      illness: [ebpp("§ 22 Abs. 3", "S. 265")],
      noShow: [ebpp("§ 22 Abs. 1, § 23 Abs. 1", "S. 265")],
      retake: [ebpp("§ 26 Abs. 1, 2 und 6", "S. 267")],
      passing: [ebpp("§ 19 Abs. 3, § 21 Abs. 1", "S. 264")],
      inspection: [ebpp("§ 25 Abs. 2", "S. 266")],
      disadvantage: [ebpp("§ 18 Abs. 1", "S. 263")],
    },
    // The second retake by the semester after next, counted from the last semester the first one could fall in.
    { withinSemesters: [2, 4] },
  ),
  ownGeneralPart(
    "bildung-und-erziehung-ma2017",
    "AT M.A. Bildung und Erziehung 2017",
    { writtenWorkingDays: 8, oralWorkingDays: 8 },
    {
      withdrawal: [bildung("§ 25 Abs. 1 S. 3 und 4", "S. 136")],
      illness: [bildung("§ 25 Abs. 2", "S. 137")],
      noShow: [bildung("§ 25 Abs. 1 S. 1, Abs. 3", "S. 136 f.")],
      retake: [bildung("§ 19 Abs. 1, 2 und 6", "S. 134")],
      passing: [bildung("§ 14 Abs. 3 S. 2", "S. 131"), bildung("§ 18 Abs. 1", "S. 133")],
      inspection: [bildung("§ 28 Abs. 2", "S. 138")],
      disadvantage: [bildung("§ 10 Abs. 4", "S. 128")],
    },
    { withinSemesters: [2, 2] },
  ),
  ifeMaster2012("erwachsenenbildung-ma2012", "AT M.A. Erwachsenenbildung/Weiterbildung 2012", [
    "S. 277",
    "S. 279",
    "S. 281",
    "S. 282",
    "S. 284",
    "S. 286",
  ]),
  ifeMaster2012("schulforschung-ma2012", "AT M.A. Schulforschung und Schulentwicklung 2012", [
    "S. 297",
    "S. 299",
    "S. 301",
    "S. 302",
    "S. 304",
    "S. 306",
  ]),
  schulforschungMaster(),
];
