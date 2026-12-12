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
    // Informatik's Bachelor modules: the programme's letters and four digits (INFM1110, MEINFM3164, BIOINFM2021, KOINFM3110,
    // KOGM1210) and Kognitionswissenschaft's überfachliche Kompetenzen (KOÜBK3610).
    department: "informatik",
    pattern: "(?:INFM|MEINFM|BIOINFM|KOINFM|KOGM)[0-9]{4}|KOÜBK[0-9]{4}",
    inText: true,
    examples: ["INFM1110", "MEINFM3164", "BIOINFM2021", "KOINFM3110", "KOGM1210", "KOÜBK3610"],
  },
  {
    // Informatik's Master modules: the area's letters, a dash and four digits (INFO-4110, BIO-4120, ML-4103, MEDI-4510,
    // MEDZ-4250), and a lecture's and a seminar's half with -V and -S (INFO-4504-V).
    department: "informatik",
    pattern: "(?:INFO|BIO|ML|MEDI|MEDZ)-[0-9]{4}(?:-[VS])?",
    inText: true,
    examples: ["INFO-4110", "BIO-4120", "ML-4103", "MEDI-4510", "MEDZ-4250", "INFO-4504-V"],
  },
  {
    // The few modules the Veranstaltungsverzeichnis prints only without a dash (BIOINF4270, MEDZ4610). The list prints most
    // Bioinformatik modules as "BIOINF4110 (entspricht BIO-4110)" too, and the catalog keeps the ordinance's BIO-4110, so these
    // forms count in a title only among the student's own codes, never hiding a BIO- code later in it.
    department: "informatik",
    pattern: "BIOINF[0-9]{4}|MEDZ[0-9]{4}",
    inText: false,
    examples: ["BIOINF4270", "MEDZ4610"],
  },
];
