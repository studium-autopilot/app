/**
 * The place in a formula's source while `parseFormula.ts` reads it, and what is read there as it stands: a command's name, words, a
 * bracket.
 */
import { SYMBOLS } from "./symbols";

/** A cloze card's active gap inside a text or formula: private-use characters, which no card text keeps (`parse.ts`). */
export const GAP_OPEN = "\uE000";
export const GAP_CLOSE = "\uE001";
/** Opens a gap whose answer is hidden: up to `GAP_CLOSE` stand words ("[…]", a hint), not formula. */
export const GAP_HIDDEN = "\uE002";

export class FormulaError extends Error {}
export const fail = (): never => {
  throw new FormulaError();
};

export interface Cursor {
  text: string;
  at: number;
  depth: number;
}

export const peekCommand = (c: Cursor): string | null => {
  if (c.text[c.at] !== "\\") return null;
  return /^\\([A-Za-z]+\*?|[^A-Za-z])/.exec(c.text.slice(c.at, c.at + 40))?.[1] ?? "";
};
export const skipSpace = (c: Cursor) => {
  while (c.at < c.text.length && /[\s~]/.test(c.text.charAt(c.at))) c.at++;
};

/** The text of `{…}` as it stands, for words. */
export function rawBraces(c: Cursor): string {
  skipSpace(c);
  if (c.text[c.at] !== "{") return fail();
  let depth = 0;
  for (let i = c.at; i < c.text.length; i++) {
    if (c.text[i] === "\\") i++;
    else if (c.text[i] === "{") depth++;
    else if (c.text[i] === "}" && --depth === 0) {
      const inner = c.text.slice(c.at + 1, i);
      c.at = i + 1;
      return inner.replace(/\\([%$&#_{}])/g, "$1").replace(/[\uE000-\uE002]/g, "");
    }
  }
  return fail();
}

/** The bracket after `\left` or `\right`: "." is none. */
export function parseDelimiter(c: Cursor): string {
  skipSpace(c);
  const command = peekCommand(c);
  if (command) {
    c.at += command.length + 1;
    return command === "|" ? "‖" : (SYMBOLS.get(command)?.text ?? command);
  }
  const char = c.text[c.at];
  if (char === undefined) return fail();
  c.at++;
  return char === "." ? "" : char;
}
