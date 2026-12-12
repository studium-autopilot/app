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
    // Institut für Erziehungswissenschaft: the handbooks print bare module numbers (1, 7a, 8.IIb, 14.3, 9b.1), so the catalogs put
    // the programme before them: EWSA- (B.A. Erziehungswissenschaft und Soziale Arbeit/Erwachsenenbildung), SAW- (B.A. Soziale
    // Arbeit und Weiterbildung). No title prints these.
    department: "erziehungswissenschaft",
    pattern: "(?:EWSA|SAW)-[0-9]{1,2}[a-z]?(?:\\.(?:I{1,2}[ab]|[0-9]{1,2}))?",
    inText: false,
    examples: ["EWSA-1", "EWSA-7a", "EWSA-8.IIa", "EWSA-14.10", "SAW-10b", "SAW-9b.1"],
  },
  {
    // Institut für Politikwissenschaft: the Masters' handbooks print M1 ... M16, with the programme before them: PIR- (M.A. Peace
    // Research and International Relations), MPPSC- (Master of Public Policy and Social Change).
    department: "politikwissenschaft",
    pattern: "(?:PIR|MPPSC)-M[0-9]{1,2}",
    inText: false,
    examples: ["PIR-M1", "PIR-M16", "MPPSC-M8"],
  },
  {
    // Empirische Kulturwissenschaft, M.A.: the core modules M 1 ... M 5 and the Profillinien's MA-MuSa-01, MA-Div-02, MA-Dig-03,
    // with the programme before them (EKW-).
    department: "ekw",
    pattern: "EKW-(?:M [1-5]|MA-(?:MuSa|Div|Dig)-0[1-3])",
    inText: false,
    examples: ["EKW-M 1", "EKW-M 5", "EKW-MA-MuSa-01", "EKW-MA-Div-02", "EKW-MA-Dig-03"],
  },
];
