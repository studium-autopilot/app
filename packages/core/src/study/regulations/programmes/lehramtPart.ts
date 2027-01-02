/**
 * What the rules of every Lehramt subject repeat from the two general parts: the last study semester, the additional CP of the
 * M.Ed., the cut of the Fachnote and the sources of a thesis admission. A subject's file adds its Besonderer Teil.
 */
import { AT_BED, AT_MED, atBed, atMed } from "../lehramtSources";
import type { RuleSource, StudyRules } from "../types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";

/** An ordinance or its amendment as the Amtliche Bekanntmachungen of `year` published it: `bt("BT B.Ed. Latein 2015", 2015)("§ 6", "S. 559")`. */
export const bt =
  (doc: string, year: number) =>
  (ref: string, page: string): RuleSource => ({ doc, ref, page, kind: "ordinance", url: `${AMTLBEK}${year}/` });

type Rules = Omit<StudyRules, "procedure" | "allExamsBy" | "trackChoice" | "thesis" | "abroadApplication" | "grade"> & {
  /** The exam rules where the department names a certificate deadline of its own (`bed2015-informatik`). */
  procedure?: string;
  /** Who may finish later: AT § 1 Abs. 8, for the languages the subject requires. */
  languages?: { wording: string; ref: string };
  admission: { wording: string; sources: readonly RuleSource[] };
  grade: { wording: string; sources: readonly RuleSource[] };
};

export function bedSubject({ procedure, languages, admission, grade, ...rules }: Rules): StudyRules {
  const exams = [atBed("§ 8a S. 1"), atBed("§ 8a S. 2")];
  return {
    ...rules,
    procedure: procedure ?? "bed2015",
    allExamsBy: languages
      ? {
          studySemester: 12,
          wording: languages.wording,
          sources: [...exams, { ...AT_BED, ref: languages.ref, page: "S. 472" }],
        }
      : { studySemester: 12, sources: exams },
    trackChoice: null,
    thesis: {
      admission: { ...admission, ects: null, sources: [...admission.sources, atBed("§ 15 Nr. 3")] },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      ...grade,
      decimals: 1,
      cut: true,
      sources: [...grade.sources, atBed("§ 14 Abs. 2"), atBed("§ 14 Abs. 3 S. 2")],
    },
  };
}

export function medSubject({
  procedure,
  languages,
  admission,
  grade,
  ...rules
}: Omit<Rules, "additional">): StudyRules {
  const exams = [atMed("§ 8a S. 1"), atMed("§ 8a S. 2")];
  return {
    ...rules,
    procedure: procedure ?? "med2018",
    allExamsBy: languages
      ? {
          studySemester: 8,
          wording: languages.wording,
          sources: [...exams, { ...AT_MED, ref: languages.ref, page: "S. 797" }],
        }
      : { studySemester: 8, sources: exams },
    trackChoice: null,
    thesis: {
      admission: {
        ...admission,
        ects: null,
        sources: [...admission.sources, atMed("§ 15 Nr. 4"), atMed("§ 15 Nr. 5")],
      },
      allocation: null,
    },
    abroadApplication: null,
    grade: {
      ...grade,
      decimals: 1,
      cut: true,
      sources: [...grade.sources, atMed("§ 14 Abs. 2"), atMed("§ 14 Abs. 3 S. 2")],
    },
    additional: { maxEcts: 21, wording: "über alle Bereiche zusammen", sources: [atMed("§ 1 Abs. 4 S. 4")] },
  };
}

/** The Vorleistungen Masterstudium: modules of the M.Ed. a B.Ed. student may take in advance (AT § 3c). */
export const inAdvance = (maxEcts: number, wording: string, source: RuleSource): StudyRules["additional"] => ({
  maxEcts,
  wording,
  sources: [source, { ...AT_BED, ref: "§ 3c" }],
});
