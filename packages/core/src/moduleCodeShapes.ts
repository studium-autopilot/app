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
    // Physik: Grundkurse PGK1, PGKAM, Mathematik MP1, Praktika PP1, Vertiefungsfächer VF1–VF9, the Master's FSMA and MKPP.
    department: "physik",
    pattern: "PGK[0-9]|PGK(?:AM|OP)|MP[0-9]|PP[0-9]|VF[0-9]|FSMA|MKPP",
    inText: false,
    examples: ["PGK1", "PGKAM", "MP4", "PP3", "VF7", "FSMA", "MKPP"],
  },
  {
    // Physik's Bachelor modules of Experimental- and Theoretical Physics: BMEPAAP, BMEPPNK, BMTPQM.
    department: "physik",
    // Not searched in text: PO 2013's own modules (PHY-BMEPAAP) print the same letters as PO 2022's.
    pattern: "BM[ET]P[A-Z]{2,4}",
    inText: false,
    examples: ["BMEPAAP", "BMEPPNK", "BMTPQM", "BMTPFQT"],
  },
  {
    // Physik's generic printed codes and PO 2013's own modules with the catalogs' prefix: PHY-OP, PHY-MA, PHY-BMEPAAP.
    department: "physik",
    pattern: "PHY-[A-Z][A-Z0-9]{1,8}",
    inText: false,
    examples: ["PHY-OP", "PHY-FINAL", "PHY-MA", "PHY-BMEPAAP", "PHY-PGK3", "PHY-BA"],
  },
  {
    // Fachbereich Biologie, B.Sc. PO 2024: "Bio-" and three capitals (Bio-BMZ, Bio-MTP), a Schwerpunktmodul with two digits more
    // (Bio-FBB01, Bio-NEU05).
    department: "biologie",
    pattern: "Bio-[A-Z]{3}(?:[0-9]{2})?",
    inText: true,
    examples: ["Bio-BMZ", "Bio-MTP", "Bio-FBB01", "Bio-NEU05"],
  },
  {
    // Fachbereich Biologie, the Masters of 2024: the programme's letters, a dash and three digits (CIB-004, MIB-100, BEE-009).
    department: "biologie",
    pattern: "(?:CIB|MIB|BEE)-[0-9]{3}",
    inText: true,
    examples: ["CIB-004", "MIB-100", "BEE-009"],
  },
  {
    // Geographisches Institut, B.Sc. Geographie: "GEO", a space, and two digits or IMP (GEO 21, GEO IMP).
    department: "geographie",
    pattern: "GEO (?:[0-9]{2}|IMP)",
    inText: true,
    examples: ["GEO 11", "GEO 62", "GEO IMP"],
  },
];
