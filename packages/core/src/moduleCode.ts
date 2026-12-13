/**
 * Module codes as the departments' handbooks print them (`moduleCodeShapes.ts`): WiWi's B110, SQ100, B3X1, E371A, CM5_02, WE4_01,
 * QDS-EC1a, and the forms other departments add. A code is one module in every catalog; where two departments print the same
 * code for different modules, or a printed code is too generic to name one module, the catalog writes it with its programme's
 * prefix (`MEW-MA-01`), which `shortModuleCode` drops where room is short.
 */
import { CODE_SHAPES } from "./moduleCodeShapes";

const union = (shapes: readonly { pattern: string }[]) => shapes.map((shape) => `(?:${shape.pattern})`).join("|");
const EXACT = new RegExp(`^(?:${union(CODE_SHAPES)})$`);
const IN_TEXT = new RegExp(asWord(`(${union(CODE_SHAPES.filter((shape) => shape.inText))})`), "u");
const IN_TEXT_ALL = new RegExp(IN_TEXT.source, "gu");

export type ModuleCode = string;

export function isModuleCode(value: string): value is ModuleCode {
  return EXACT.test(value);
}

/**
 * A regular expression source (for the `u` flag) that matches `source` only as a word of its own: no letter of any script
 * (umlauts and ß too) and no digit right before or after it. A code runs on into a letter as much as into a digit: "B100a" and
 * "ÜOC1" hold no code, while "SQ100-Kurs", "B180-1" and "Übung_B110" do.
 */
export function asWord(source: string): string {
  return `(?<![\\p{L}\\p{N}])(?:${source})(?![\\p{L}\\p{N}])`;
}

/** The text begins with `code` as a word of its own (`asWord`): "B180-1 Übung" with B180, not "OC10" or "OC1a" with OC1. */
export function startsWithCode(text: string, code: string): boolean {
  return code !== "" && text.startsWith(code) && !/^[\p{L}\p{N}]/u.test(text.slice(code.length));
}

/**
 * The code without the prefix every module of its programme carries ("EC1a" for QDS-EC1a, "MA-01" for MEW-MA-01): the part
 * that tells a student's modules apart, for a place with no room for the whole code. A code without such a prefix stays whole.
 */
export function shortModuleCode(code: ModuleCode): string {
  const dash = code.indexOf("-");
  return dash > 0 ? code.slice(dash + 1) : code;
}

/**
 * First module code in free text ("Klausur B110", "SQ100-Kurs"), else null: only forms distinctive enough to stand for a module
 * anywhere. A generic form counts only among the student's own catalog's codes (`catalogModuleInText`).
 */
export function moduleCodeInText(text: string): ModuleCode | null {
  const match = IN_TEXT.exec(text);
  return match ? (match[1] ?? null) : null;
}

/** Every distinctive code in free text (`moduleCodeInText`), in order, with the index it starts at. */
export function moduleCodesInText(text: string): { code: ModuleCode; start: number }[] {
  return [...text.matchAll(IN_TEXT_ALL)].map((match) => ({ code: match[1] ?? "", start: match.index ?? 0 }));
}
