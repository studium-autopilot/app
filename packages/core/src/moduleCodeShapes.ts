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
    // The Psychologie Bachelors' modules (PSYALG1, PSYWISS2, PSYLABPRAK) and the polyvalent Bachelor's own (PPSYPRAK1), listed
    // one by one: a bare `PSY[A-Z]+` would take an upper-case "PSYCHOLOGIE" in a title for a code.
    department: "psychologie",
    pattern:
      "PSY(?:ALG[12]|BIO|SOZ|ENTW|PERS|VERT[12]?|WISS[12]|STA[12]|EXP[12]|MET|VDIAG|PAED|WIRT|WKM|V(?:WKM|WIRT|PAED)|DIG[12]|THEO|LABPRAK|WAHL|PRAK|THES)|PPSY(?:VERT[12]|EXP|DIAG|ANW|VERF|MED|THRP|PRAK[12]|THES)",
    inText: true,
    examples: ["PSYALG1", "PSYWISS2", "PSYVWKM", "PSYLABPRAK", "PPSYPRAK1", "PPSYTHRP"],
  },
  {
    // Three printed codes the 2026 amendments gave another module (PSYDIAG with 3 instead of 6 ECTS, PSYEINF, PSYKLIN): the PO
    // 2021 catalogs keep the printed code, the PO 2026 ones write it with their prefix. Not in text: a title printing PSYDIAG
    // names whichever module the student's own catalog has (`catalogModuleInText`).
    department: "psychologie",
    pattern: "PSY(?:DIAG|EINF|KLIN)",
    inText: false,
    examples: ["PSYDIAG", "PSYEINF", "PSYKLIN"],
  },
  {
    // The PO 2026 catalogs' prefixed forms of those three (BPSY-PSYDIAG, PPSY-PSYKLIN): each names one module in every catalog,
    // so a title that prints one finds it only in the catalog that has it, never the other PO's module of the same printed code.
    department: "psychologie",
    pattern: "(?:BPSY|PPSY)-PSY(?:DIAG|EINF|KLIN)",
    inText: true,
    examples: ["BPSY-PSYDIAG", "PPSY-PSYEINF", "PPSY-PSYKLIN"],
  },
  {
    // M.Sc. Psychologie (MPSYMETH, MPSYELC4) and M.Sc. Klinische Psychologie und Psychotherapie (M_KliPP_BQTIII).
    department: "psychologie",
    pattern: "MPSY(?:METH|KOGP|ELC[1-4]|SCI[1-3]|PRAK|DIAG|THES)|M_KliPP_[A-Z]+",
    inText: true,
    examples: ["MPSYMETH", "MPSYELC4", "MPSYSCI3", "MPSYTHES", "M_KliPP_BQTIII", "M_KliPP_S", "M_KliPP_MA"],
  },
];
