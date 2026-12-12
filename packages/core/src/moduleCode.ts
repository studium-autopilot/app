/**
 * Module codes as the departments' handbooks print them (`moduleCodeShapes.ts`): WiWi's B110, SQ100, B3X1, E371A, CM5_02, WE4_01,
 * QDS-EC1a, and the forms other departments add. A code is one module in every catalog; where two departments print the same
 * code for different modules, or a printed code is too generic to name one module, the catalog writes it with its programme's
 * prefix (`MEW-MA-01`), which `shortModuleCode` drops where room is short.
 */
import { CODE_SHAPES } from "./moduleCodeShapes";

const union = (shapes: readonly { pattern: string }[]) => shapes.map((shape) => `(?:${shape.pattern})`).join("|");
const EXACT = new RegExp(`^(?:${union(CODE_SHAPES)})$`);
const IN_TEXT = new RegExp(`(?:^|[^A-Z0-9])(${union(CODE_SHAPES.filter((shape) => shape.inText))})(?=[^A-Z0-9]|$)`);

export type ModuleCode = string;

export function isModuleCode(value: string): value is ModuleCode {
  return EXACT.test(value);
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
