/**
 * The FB Asien- und Orientwissenschaften' older general parts, each amended in 2019 (AmtlBek 2019 Nr. 14): the B.A. without
 * Flexibilitätsfenster (AmtlBek 2012 Nr. 15 S. 1088-1108: Koreanistik, Ethnologie, Indologie), with it (S. 1116-1137: Sinologie)
 * and over four years (S. 1138-1158: Japanologie, Sinologie mit berufspraktischem Schwerpunkt), the M.A. (2012 Nr. 17
 * S. 1322-1341) and the M.A. Politik und Gesellschaft Ostasiens (2012 Nr. 13 S. 609-624). All five say the same: three working
 * days' withdrawal before an oral exam, each retake by the semester after next counted from the failed one, no Überdenkung, no
 * grace weeks, no deadline for a Nachteilsausgleich. What they say beyond that, the programmes' catalogs note: an
 * Orientierungsprüfung's exams have one retake only (B.A. § 9), and exams imported from another programme follow its rules (B.A.
 * § 33 Abs. 5, M.A. § 25 Abs. 5).
 */
import type { ExamProcedure, RuleSource } from "./types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";

/** Each rule's paragraph and page in one of the general parts; `amended` is the 2019 amendment of the passing rule. */
interface Places {
  withdrawal: [ref: string, page: string];
  illness: [ref: string, page: string];
  noShow: [ref: string, page: string];
  retake: [ref: string, page: string];
  passing: [ref: string, page: string];
  amended: [ref: string, page: string];
  inspection: [ref: string, page: string];
  disadvantage: [ref: string, page: string];
}

function aow(id: string, name: string, amendment: string, places: Places): ExamProcedure {
  const at = ([ref, page]: [string, string]): RuleSource => ({
    doc: name,
    ref,
    page,
    kind: "ordinance",
    url: `${AMTLBEK}2012/`,
  });
  const [ref, page] = places.amended;
  return {
    id,
    name,
    withdrawal: {
      writtenWorkingDays: 1,
      oralWorkingDays: 3,
      saturdayCounts: false,
      sources: [at(places.withdrawal)],
    },
    illness: { sources: [at(places.illness)], certificate: null },
    noShow: { sources: [at(places.noShow)] },
    retake: {
      maxAttempts: 3,
      withinSemesters: [2, 2],
      fromPrevious: true,
      graceWeeks: null,
      passedRepeatable: false,
      sources: [at(places.retake)],
    },
    passing: {
      passedUpTo: 4,
      averageDecimals: 2,
      averageCut: true,
      sources: [at(places.passing), { doc: amendment, ref, page, kind: "ordinance", url: `${AMTLBEK}2019/` }],
    },
    inspection: { withinWeeks: 4, sources: [at(places.inspection)] },
    reconsideration: null,
    disadvantage: { weeksBefore: null, sources: [at(places.disadvantage)] },
  };
}

export const AOW_GENERAL_PARTS: readonly ExamProcedure[] = [
  aow(
    "aow-ba2012",
    "AT B.A. Asien- und Orientwissenschaften 2012",
    "AT B.A. Asien- und Orientwissenschaften, Änderung 2019",
    {
      withdrawal: ["§ 33 Abs. 1 S. 3 und 4", "S. 1105"],
      illness: ["§ 33 Abs. 2", "S. 1106"],
      noShow: ["§ 33 Abs. 1 und 3", "S. 1105 f."],
      retake: ["§ 27 Abs. 1, 2 und 6", "S. 1103"],
      passing: ["§ 22 Abs. 3 S. 2, § 26 Abs. 1", "S. 1100, 1102"],
      amended: ["Art. 2 Nr. 1 (§ 26 Abs. 1 S. 1)", "S. 375"],
      inspection: ["§ 36 Abs. 2", "S. 1107"],
      disadvantage: ["§ 18 Abs. 4", "S. 1097 f."],
    },
  ),
  aow(
    "aow-ba2012-mf",
    "AT B.A. Asien- und Orientwissenschaften mit Flexibilitätsfenster 2012",
    "AT B.A. Asien- und Orientwissenschaften mit Flexibilitätsfenster, Änderung 2019",
    {
      withdrawal: ["§ 33 Abs. 1 S. 3 und 4", "S. 1134"],
      illness: ["§ 33 Abs. 2", "S. 1135"],
      noShow: ["§ 33 Abs. 1 und 3", "S. 1134 f."],
      retake: ["§ 27 Abs. 1, 2 und 6", "S. 1132"],
      passing: ["§ 22 Abs. 3 S. 2", "S. 1129"],
      amended: ["§ 26 Abs. 1 S. 1", "S. 377"],
      inspection: ["§ 36 Abs. 2", "S. 1136"],
      disadvantage: ["§ 18 Abs. 4", "S. 1126"],
    },
  ),
  aow(
    "aow-ba8-2012",
    "AT B.A. Asien- und Orientwissenschaften, vierjährig, 2012",
    "AT B.A. Asien- und Orientwissenschaften, vierjährig, Änderung 2019",
    {
      withdrawal: ["§ 33 Abs. 1 S. 3 und 4", "S. 1155"],
      illness: ["§ 33 Abs. 2", "S. 1156"],
      noShow: ["§ 33 Abs. 1 und 3", "S. 1155 f."],
      retake: ["§ 27 Abs. 1, 2 und 6", "S. 1153"],
      passing: ["§ 22 Abs. 3 S. 2", "S. 1150"],
      amended: ["§ 26 Abs. 1 S. 1", "S. 380"],
      inspection: ["§ 36 Abs. 2", "S. 1157"],
      disadvantage: ["§ 18 Abs. 4", "S. 1147"],
    },
  ),
  aow(
    "aow-ma2012",
    "AT M.A. Asien- und Orientwissenschaften 2012",
    "AT M.A. Asien- und Orientwissenschaften, Änderung 2019",
    {
      withdrawal: ["§ 25 Abs. 1 S. 3 und 4", "S. 1338"],
      illness: ["§ 25 Abs. 2", "S. 1338"],
      noShow: ["§ 25 Abs. 1 und 3", "S. 1338 f."],
      retake: ["§ 19 Abs. 1, 2 und 6", "S. 1335 f."],
      passing: ["§ 14 Abs. 3 S. 2", "S. 1332"],
      amended: ["§ 18 Abs. 1 S. 1", "S. 383"],
      inspection: ["§ 28 Abs. 2", "S. 1340"],
      disadvantage: ["§ 10 Abs. 4", "S. 1330"],
    },
  ),
  aow(
    "pgo-ma2012",
    "AT M.A. Politik und Gesellschaft Ostasiens 2012",
    "AT M.A. Politik und Gesellschaft Ostasiens, Änderung 2019",
    {
      withdrawal: ["§ 25 Abs. 1 S. 3 und 4", "S. 622"],
      illness: ["§ 25 Abs. 2", "S. 622"],
      noShow: ["§ 25 Abs. 1 und 3", "S. 622 f."],
      retake: ["§ 19 Abs. 1, 2 und 6", "S. 620"],
      passing: ["§ 14 Abs. 3 S. 2", "S. 617"],
      amended: ["§ 18 Abs. 1 S. 1", "S. 386"],
      inspection: ["§ 28 Abs. 2", "S. 624"],
      disadvantage: ["§ 10 Abs. 4", "S. 615"],
    },
  ),
];
