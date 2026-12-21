/**
 * The Lehramt Gymnasium's general parts as every subject's rules, the degree frames and the exam procedures cite them: the B.Ed.
 * AT 2015 (AmtlBek 14/2015, S. 470–491) and the M.Ed. AT 2018 (AmtlBek 20/2018, S. 795–823), paged in the cumulated versions of
 * 05.08.2026. The paragraphs more than one subject or frame cites stand here with their pages, so a page is set, and fixed, once
 * for all of them: `atBed("§ 8a S. 1")`. A paragraph only one subject cites stays with it as `{ ...AT_BED, ref, page }`.
 */
import type { RuleSource } from "./types";

const AMTLBEK =
  "https://uni-tuebingen.de/einrichtungen/verwaltung/i-universitaetsentwicklung-struktur-und-recht/abteilung-3-recht/amtliche-bekanntmachungen/";

export const AT_BED = { doc: "AT B.Ed. 2015", kind: "ordinance" as const, url: `${AMTLBEK}2015/` };
export const AT_MED = { doc: "AT M.Ed. 2018", kind: "ordinance" as const, url: `${AMTLBEK}2018/` };

/** The exam procedures' paragraphs, the same in both general parts (`generalParts.ts`). */
type ProcedureRef =
  | "§ 10 Abs. 4"
  | "§ 14 Abs. 3, § 18 Abs. 1"
  | "§ 19 Abs. 1 und 2"
  | "§ 25 Abs. 1 und 4"
  | "§ 25 Abs. 2"
  | "§ 25 Abs. 3"
  | "§ 28 Abs. 2 und 3";

const BED_PAGES = {
  // Structure, subjects and the thesis's place.
  "§ 1 Abs. 4": "S. 471",
  "§ 1 Abs. 5 S. 2": "S. 471",
  "§ 3 Abs. 2": "S. 472",
  "§ 3 Abs. 3 S. 1": "S. 472",
  // The last study semester for all exams, its consequence.
  "§ 8a S. 1": "S. 478",
  "§ 8a S. 2": "S. 478",
  // Grades: the scale, a grade of several exams cut to one decimal.
  "§ 14 Abs. 2": "S. 482",
  "§ 14 Abs. 3 S. 2": "S. 482",
  // Thesis admission: Nr. 3 is the Besonderer Teil's own requirements.
  "§ 15 Nr. 3": "S. 483",
  // The Gesamtnote: the weights, its cut, each subject's Fachnote left to its Besonderer Teil.
  "§ 21 Abs. 2 S. 1": "S. 486 f.",
  "§ 21 Abs. 2 S. 2": "S. 487",
  "§ 21 Abs. 2 S. 3": "S. 487",
  // The exam procedures'.
  "§ 10 Abs. 4": "S. 479",
  "§ 14 Abs. 3, § 18 Abs. 1": "S. 482, 485",
  "§ 19 Abs. 1 und 2": "S. 485 f.",
  "§ 25 Abs. 1 und 4": "S. 488 f.",
  "§ 25 Abs. 2": "S. 488",
  "§ 25 Abs. 3": "S. 489",
  "§ 28 Abs. 2 und 3": "S. 491",
} as const satisfies Record<ProcedureRef, string> & Record<string, string>;

const MED_PAGES = {
  // Structure, subjects, the Schulpraxissemester and the thesis's place; Abs. 4 S. 4 caps the additional CP.
  "§ 1 Abs. 4": "S. 796 f.",
  "§ 1 Abs. 4 S. 4": "S. 797",
  "§ 1 Abs. 5 S. 2-4": "S. 797",
  "§ 3 Abs. 2": "S. 798",
  "§ 3 Abs. 3 S. 1": "S. 798",
  "§ 3a S. 1": "S. 798",
  "§ 8a S. 1": "S. 807",
  "§ 8a S. 2": "S. 807",
  "§ 14 Abs. 2": "S. 811 f.",
  "§ 14 Abs. 3 S. 2": "S. 812",
  // Thesis admission: Nr. 4 the Schulpraxissemester, Nr. 5 the Besonderer Teil's own requirements.
  "§ 15 Nr. 4": "S. 812",
  "§ 15 Nr. 5": "S. 812",
  "§ 17 Abs. 1 S. 1": "S. 813",
  "§ 21 Abs. 2 S. 1": "S. 817",
  "§ 21 Abs. 2 S. 2": "S. 817",
  "§ 21 Abs. 2 S. 3": "S. 817",
  // The exam procedures'.
  "§ 10 Abs. 4": "S. 808",
  "§ 14 Abs. 3, § 18 Abs. 1": "S. 812, 815",
  "§ 19 Abs. 1 und 2": "S. 815 f.",
  "§ 25 Abs. 1 und 4": "S. 820",
  "§ 25 Abs. 2": "S. 820",
  "§ 25 Abs. 3": "S. 820",
  "§ 28 Abs. 2 und 3": "S. 823",
} as const satisfies Record<ProcedureRef, string> & Record<string, string>;

export type BedRef = keyof typeof BED_PAGES;
export type MedRef = keyof typeof MED_PAGES;
/** A paragraph both general parts have, cited by the same words: the exam procedures'. */
export type LehramtRef = BedRef & MedRef;

export const atBed = (ref: BedRef): RuleSource => ({ ...AT_BED, ref, page: BED_PAGES[ref] });
export const atMed = (ref: MedRef): RuleSource => ({ ...AT_MED, ref, page: MED_PAGES[ref] });
