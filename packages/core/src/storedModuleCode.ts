/**
 * A module code as a stored or synced record carries it. Another of the student's devices may run a newer build whose catalogs
 * print codes of a form this build doesn't know (`moduleCodeShapes.ts`), and a record this build reads it also writes back on the
 * next edit: a reader that took only `isModuleCode` would drop that code for every device. So readers of stored records (sync
 * rows, the connector's sealed inbox items and text pack) keep any code that could be one; `isModuleCode` still decides what a
 * code is wherever one is found or chosen (catalogs, central data, text, an assistant's arguments).
 *
 * Could be one: at most `MAX_STORED_CODE` UTF-16 units of letters (any script, with their marks), digits, punctuation and
 * symbols, with single spaces between runs. Handbooks print codes with spaces, dots and umlauts ("EKW-B 1", "EWSA-8.IIa",
 * "JURNF-Ö1"); the longest known are under 20 characters, so 40 leaves room for a programme's prefix. What it refuses (an empty
 * or overlong string, a control or bidi character, a line break, a tab, a leading, trailing or double space) no build writes.
 */
import type { ModuleCode } from "./moduleCode";

export const MAX_STORED_CODE = 40;

const RUN = "[\\p{L}\\p{M}\\p{N}\\p{P}\\p{S}]+";
const STORED = new RegExp(`^${RUN}(?: ${RUN})*$`, "u");

export function isStoredModuleCode(value: unknown): value is ModuleCode {
  return typeof value === "string" && value.length <= MAX_STORED_CODE && STORED.test(value);
}
