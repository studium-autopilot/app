/**
 * What the rules of the Fachbereich's education programmes cite, and the clauses they share: the Institut für
 * Erziehungswissenschaft's masters, the Hector-Institut's programmes and the M.Sc. Schulpsychologie.
 */
import type { RuleSource, StudyRules } from "../types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";

/** A citation of one document of the Amtliche Bekanntmachungen: `bt("§ 12 S. 1", "S. 84")`. */
export type Cite = (ref: string, page: string) => RuleSource;
export const published =
  (doc: string, year: number): Cite =>
  (ref, page) => ({ doc, ref, page, kind: "ordinance", url: `${AMTLBEK}${year}/` });
export const handbook =
  (doc: string, url: string, kind: "handbook" | "modelPlan" = "handbook"): Cite =>
  (ref, page) => ({ doc, ref, page, kind, url });

const MRPO = published("MRPO 2021", 2021);
const BRPO = published("BRPO 2021", 2021);

/** Each Besonderer Teil's deadline keeps the Prüfungsanspruch where the student isn't at fault (its S. 2). */
export const allExamsBy = (studySemester: number, source: RuleSource): StudyRules["allExamsBy"] => ({
  studySemester,
  wording: "später, wer die Fristüberschreitung nicht zu vertreten hat",
  sources: [source],
});

/** The thesis's admission: the modules it names, or a number of CP (`ects`). */
export const thesisAfter = (wording: string, ects: number | null, source: RuleSource): StudyRules["thesis"] => ({
  admission: { wording, ects, sources: [source] },
  allocation: null,
});
export const thesisFrom = (ects: number, source: RuleSource) =>
  thesisAfter(`Module im Umfang von mindestens ${ects} CP bestanden`, ects, source);

/** A Gesamtnote with two decimals, as the Rahmenordnung sets them where the Besonderer Teil doesn't. */
const withTwoDecimals =
  (rahmen: RuleSource) =>
  (wording: string, source: RuleSource): StudyRules["grade"] => ({
    wording,
    decimals: 2,
    cut: null,
    sources: [source, rahmen],
  });
export const masterGrade = withTwoDecimals(MRPO("§ 35 Abs. 2", "S. 131"));
export const bachelorGrade = withTwoDecimals(BRPO("§ 35 Abs. 2", "S. 86"));

/** No Besonderer Teil here allows credits beyond the degree, which the Rahmenordnung leaves to it (§ 2 Abs. 5 S. 1). */
export const NO_ADDITIONAL_BACHELOR = { maxEcts: 0, sources: [BRPO("§ 2 Abs. 5 S. 1", "S. 70")] };
export const NO_ADDITIONAL_MASTER = { maxEcts: 0, sources: [MRPO("§ 2 Abs. 5 S. 1", "S. 115")] };
