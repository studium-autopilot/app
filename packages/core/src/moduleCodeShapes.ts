/**
 * The forms of module codes the bundled catalogs use, one entry per form, with the department whose handbook prints it. A code is
 * one module in every catalog (`docs/study-model.md` › Module codes): a form here only says what a code may look like, never
 * which module it is. A department adds its forms with the catalogs that use them.
 */
export interface CodeShape {
  /** The department whose handbook prints these codes (the catalogs' `department`). */
  department: string;
  /** The code without anchors, as a regular expression source. */
  pattern: string;
  /**
   * Distinctive enough to be found in any title (ILIAS, Alma, a deadline) without knowing the student's catalog. A short or
   * generic form (`OC1`, `MA-01`) is `false`: such a code counts in a title only where the student's own catalog has it.
   */
  inText: boolean;
  /** Codes of this form, checked by the tests. */
  examples: readonly string[];
}

export const CODE_SHAPES: readonly CodeShape[] = [
  {
    // 1–4 capital letters, then a digit and two more characters (digits, or X for an elective slot), optionally a capital letter
    // for a sub-module: B110, SQ100, DS320, BA302, B3X1, E371A. Every Bachelor and the Lehramt, and most Master modules.
    department: "wiwi",
    pattern: "[A-Z]{1,4}[0-9][0-9X]{2}[A-Z]?",
    inText: true,
    examples: ["B110", "SQ100", "DS320", "BA302", "B3X1", "E371A"],
  },
  {
    // The Master handbook's colloquia and theses (CM5_02, MA5_02) and the Weltethos-Institut's modules (WE4_01).
    department: "wiwi",
    pattern: "(?:CM|MA)5_[0-9]{2}|WE4_[0-9]{2}",
    inText: true,
    examples: ["CM5_02", "MA5_10", "WE4_01"],
  },
  {
    // M.Sc. Quantitative Data Science Methods: QDS-FO1, QDS-EC1a, the thesis QDS-MT.
    department: "wiwi",
    pattern: "QDS-(?:[A-Z]{2}[0-9]{1,2}[a-z]?|MT)",
    inText: true,
    examples: ["QDS-FO1", "QDS-EC1a", "QDS-EC10", "QDS-MT"],
  },
  {
    // M.A. Deutsche Literatur (Deutsches Seminar): DLT-MA-01 to DLT-MA-10.
    department: "germanistik",
    pattern: "DLT-MA-[0-9]{2}",
    inText: true,
    examples: ["DLT-MA-01", "DLT-MA-10"],
  },
  {
    // M.A. English Literatures and Cultures (Englisches Seminar), printed with a space: ELC-MA 01.
    department: "anglistik",
    pattern: "ELC-MA [0-9]{2}",
    inText: true,
    examples: ["ELC-MA 01", "ELC-MA 09"],
  },
  {
    // M.A. Literatur- und Kulturtheorie (Fachbereich Neuphilologie): LKT-MA-01.
    department: "neuphilologie",
    pattern: "LKT-MA-[0-9]{2}",
    inText: true,
    examples: ["LKT-MA-01", "LKT-MA-09"],
  },
  {
    // M.A. Medienwissenschaft: PO 2026's MEWI-MA-1, and PO 2019's generic M1 … M9 and its profiles' M5-I … M7-II under the
    // prefix MEW-. A Roman numeral it doesn't print (MEW-M5-III) is no code at all, never its front part MEW-M5.
    department: "medienwissenschaft",
    pattern: "MEWI-MA-[1-9]|MEW-M(?:[5-7]-II?|[1-9])(?!-[IVX])",
    inText: true,
    examples: ["MEWI-MA-1", "MEWI-MA-9", "MEW-M1", "MEW-M5-I", "MEW-M7-II"],
  },
  {
    // The Philosophische Fakultät's Profillinie Digital Humanities, one module set for every Master that offers it: MA-DiHu-01.
    department: "phil",
    pattern: "MA-DiHu-0[1-3]",
    inText: true,
    examples: ["MA-DiHu-01", "MA-DiHu-03"],
  },
];
