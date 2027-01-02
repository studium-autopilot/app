/**
 * Three general parts of 2012 with the same exam rules in documents of their own: the Institut für die Kulturen des Alten Orients'
 * B.A. (AmtlBek 2012 Nr. 13 S. 583-602, amended AmtlBek 2020 Nr. 1 S. 16-18), and the Fachbereich Asien- und Orientwissenschaften's
 * B.A. with Flexibilitätsfenster (AmtlBek 2012 Nr. 15 S. 1116-1137) and M.A. (Nr. 17 S. 1322-1341), both amended AmtlBek 2019 Nr. 14
 * S. 377-384. Three working days' withdrawal before an oral exam, each retake by the semester after next counted from the failed
 * one; no Überdenkung, no grace weeks and no deadline for a Nachteilsausgleich. Read 02.01.2027.
 */
import type { ExamProcedure, RuleSource } from "./types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";

const at =
  (doc: string, year: number) =>
  (ref: string, page: string): RuleSource => ({ doc, ref, page, kind: "ordinance", url: `${AMTLBEK}${year}/` });
const ianes = at(
  "AT B.A. Ägyptologie, Altorientalische Philologie, Vorderasiatische und Palästina-Archäologie 2012",
  2012,
);
const ianesAmendment = at("AT B.A. Ägyptologie u. a., Änderungssatzung 2019", 2020);
const aowMf = at("AT B.A. Asien- und Orientwissenschaften mit Flexibilitätsfenster 2012", 2012);
const aowMfAmendment = at("AT B.A. Asien- und Orientwissenschaften mit Flexibilitätsfenster, Änderung 2019", 2019);
const aowMa = at("AT M.A. Asien- und Orientwissenschaften 2012", 2012);
const aowMaAmendment = at("AT M.A. Asien- und Orientwissenschaften, Änderung 2019", 2019);

interface Places {
  id: string;
  name: string;
  withdrawal: RuleSource;
  illness: RuleSource;
  noShow: RuleSource;
  retake: RuleSource;
  passing: readonly RuleSource[];
  inspection: RuleSource;
  disadvantage: RuleSource;
}

const procedure = (places: Places): ExamProcedure => ({
  id: places.id,
  name: places.name,
  withdrawal: {
    writtenWorkingDays: 1,
    oralWorkingDays: 3,
    saturdayCounts: false,
    sources: [places.withdrawal],
  },
  illness: { sources: [places.illness], certificate: null },
  noShow: { sources: [places.noShow] },
  retake: {
    maxAttempts: 3,
    withinSemesters: [2, 2],
    fromPrevious: true,
    graceWeeks: null,
    passedRepeatable: false,
    sources: [places.retake],
  },
  passing: { passedUpTo: 4, averageDecimals: 2, averageCut: true, sources: places.passing },
  inspection: { withinWeeks: 4, sources: [places.inspection] },
  reconsideration: null,
  disadvantage: { weeksBefore: null, sources: [places.disadvantage] },
});

export const NEAR_EAST_GENERAL_PARTS: readonly ExamProcedure[] = [
  procedure({
    id: "ianes-ba2012",
    name: "AT B.A. Ägyptologie, Altorientalische Philologie, Vorderasiatische und Palästina-Archäologie 2012",
    withdrawal: ianes("§ 33 Abs. 1 S. 3 und 4", "S. 599"),
    illness: ianes("§ 33 Abs. 2", "S. 599"),
    noShow: ianes("§ 33 Abs. 1 S. 1", "S. 599"),
    retake: ianes("§ 27 Abs. 1, 2 und 6", "S. 597"),
    passing: [ianes("§ 22 Abs. 3 S. 2", "S. 594"), ianesAmendment("§ 26 Abs. 1 S. 1", "S. 17")],
    inspection: ianes("§ 36 Abs. 2", "S. 601"),
    disadvantage: ianes("§ 18 Abs. 4", "S. 591"),
  }),
  procedure({
    id: "aow-ba2012-mf",
    name: "AT B.A. Asien- und Orientwissenschaften mit Flexibilitätsfenster 2012",
    withdrawal: aowMf("§ 33 Abs. 1 S. 3 und 4", "S. 1134"),
    illness: aowMf("§ 33 Abs. 2", "S. 1135"),
    noShow: aowMf("§ 33 Abs. 1 S. 1", "S. 1134"),
    retake: aowMf("§ 27 Abs. 1, 2 und 6", "S. 1132"),
    passing: [aowMf("§ 22 Abs. 3 S. 2", "S. 1129"), aowMfAmendment("§ 26 Abs. 1 S. 1", "S. 377")],
    inspection: aowMf("§ 36 Abs. 2", "S. 1136"),
    disadvantage: aowMf("§ 18 Abs. 4", "S. 1126"),
  }),
  procedure({
    id: "aow-ma2012",
    name: "AT M.A. Asien- und Orientwissenschaften 2012",
    withdrawal: aowMa("§ 25 Abs. 1 S. 3 und 4", "S. 1338"),
    illness: aowMa("§ 25 Abs. 2", "S. 1338"),
    noShow: aowMa("§ 25 Abs. 1 S. 1", "S. 1338"),
    retake: aowMa("§ 19 Abs. 1, 2 und 6", "S. 1335 f."),
    passing: [aowMa("§ 14 Abs. 3 S. 2", "S. 1332"), aowMaAmendment("§ 18 Abs. 1 S. 1", "S. 383")],
    inspection: aowMa("§ 28 Abs. 2", "S. 1340"),
    disadvantage: aowMa("§ 10 Abs. 4", "S. 1330"),
  }),
];
