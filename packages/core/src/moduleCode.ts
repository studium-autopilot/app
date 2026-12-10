/**
 * Module codes: 1–4 capital letters, then three characters (a digit, then digits or X as a placeholder for elective slots),
 * optionally a capital letter for sub-modules. Examples: B110, SQ100, DS320, BA302, B3X1, E371A. The Master handbook adds its
 * colloquia and theses (CM5_02, MA5_02) and the Weltethos-Institut's modules (WE4_01), and M.Sc. Quantitative Data Science
 * Methods its own codes (QDS-FO1, QDS-EC1a, the thesis QDS-MT).
 */
const CODE = "[A-Z]{1,4}[0-9][0-9X]{2}[A-Z]?|(?:CM|MA)5_[0-9]{2}|WE4_[0-9]{2}|QDS-(?:[A-Z]{2}[0-9]{1,2}[a-z]?|MT)";
const EXACT = new RegExp(`^(?:${CODE})$`);
const IN_TEXT = new RegExp(`(?:^|[^A-Z0-9])(${CODE})(?=[^A-Z0-9]|$)`);

export type ModuleCode = string;

export function isModuleCode(value: string): value is ModuleCode {
  return EXACT.test(value);
}

/**
 * The code without the prefix every module of its programme carries ("EC1a" for QDS-EC1a): the part that tells a student's
 * modules apart, for a place with no room for the whole code. A code without such a prefix stays whole.
 */
export function shortModuleCode(code: ModuleCode): string {
  const dash = code.indexOf("-");
  return dash > 0 ? code.slice(dash + 1) : code;
}

/** First module code in free text ("Klausur B110", "SQ100-Kurs"), else null. */
export function moduleCodeInText(text: string): ModuleCode | null {
  const match = IN_TEXT.exec(text);
  return match ? (match[1] ?? null) : null;
}
