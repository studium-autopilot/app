/**
 * The place in a formula's source while `parseFormula.ts` reads it, and what is read there as it stands: a command's name, words, a
 * bracket.
 */
import { SYMBOLS } from "./symbols";
import type { Formula, FormulaNode } from "./types";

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
  /** Cells of all its tables so far, the empty ones that fill up short rows among them. */
  cells: number;
}

export const peekCommand = (c: Cursor): string | null => {
  if (c.text[c.at] !== "\\") return null;
  return /^\\([A-Za-z]+\*?|[^A-Za-z])/.exec(c.text.slice(c.at, c.at + 40))?.[1] ?? "";
};
export const skipSpace = (c: Cursor) => {
  while (c.at < c.text.length && /[\s~]/.test(c.text.charAt(c.at))) c.at++;
};

/** The text of `{…}` as it stands, for a name. */
export const rawBraces = (c: Cursor): string => markedBraces(c).replace(/[\uE000-\uE002]/g, "");

/** The text of `{…}` as it stands, a gap's marks in it, for words. */
function markedBraces(c: Cursor): string {
  skipSpace(c);
  if (c.text[c.at] !== "{") return fail();
  let depth = 0;
  for (let i = c.at; i < c.text.length; i++) {
    if (c.text[i] === "\\") i++;
    else if (c.text[i] === "{") depth++;
    else if (c.text[i] === "}" && --depth === 0) {
      const inner = c.text.slice(c.at + 1, i);
      c.at = i + 1;
      return inner.replace(/\\([%$&#_{}])/g, "$1");
    }
  }
  return fail();
}

/** `\text{…}`; a cloze card's gap in it stays a gap. */
export function parseWords(c: Cursor): FormulaNode {
  const text = markedBraces(c);
  const items = pieces(text);
  return items ? { kind: "group", items } : { kind: "words", text };
}

/** `\operatorname{…}`: a function's name, also with a cloze card's gap in it. */
export function parseOperatorName(c: Cursor): FormulaNode {
  const text = markedBraces(c)
    .replace(/\\[,;: ]/g, " ")
    .trim();
  const items = pieces(text);
  return items ? { kind: "group", items, role: "op" } : { kind: "symbol", text, role: "op", face: "upright" };
}

/** The words of `text` and the gaps between them, or null without a gap. */
function pieces(text: string): Formula | null {
  const [before = "", ...marked] = text.split(/([\uE000-\uE002])/);
  if (!marked.length) return null;
  const items: Formula = before ? [{ kind: "words", text: before }] : [];
  // A mark, the words after it, the next mark …: each gap opens and closes in here.
  for (let i = 0; i < marked.length; i += 4) {
    const [open, answer = "", close, after] = marked.slice(i, i + 4);
    if (open === GAP_CLOSE || close !== GAP_CLOSE) fail();
    items.push({ kind: "gap", items: [{ kind: "words", text: answer }], hidden: open === GAP_HIDDEN });
    if (after) items.push({ kind: "words", text: after });
  }
  return items;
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
