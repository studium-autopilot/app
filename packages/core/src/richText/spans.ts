/**
 * Where formulas stand in a text: `$…$` and `\(…\)` in a line, `$$…$$` and `\[…\]` on their own (Anki's older `[$]…[/$]`,
 * `[$$]…[/$$]` and `[latex]…[/latex]` too). A dollar is often just a dollar on an economics card ("Preis in $ :: 5 $"), so `$…$` is
 * a formula only when the dollars stand close to what they hold, the opening one doesn't follow a letter or digit ("5$/Stück") and
 * the closing one isn't followed by a digit. `\$` is always a dollar, and what stands in `` `code` `` is no formula. Cards on
 * programming often have their code without the marks: a path of shell variables ("$HOME/$USER") and a regular expression's
 * brackets ("\[a-z\]+") are none either. One pass: every dollar is looked at once.
 */

export interface FormulaSpan {
  /** The whole span, delimiters included. */
  start: number;
  end: number;
  /** What stands between the delimiters. */
  source: string;
  display: boolean;
}

const PAIRS: readonly { open: string; close: string; display: boolean }[] = [
  { open: "$$", close: "$$", display: true },
  { open: "\\[", close: "\\]", display: true },
  { open: "\\(", close: "\\)", display: false },
  { open: "[$$]", close: "[/$$]", display: true },
  { open: "[$]", close: "[/$]", display: false },
  { open: "[latex]", close: "[/latex]", display: false },
];

const isSpace = (char: string) => char === "" || /\s/.test(char);
const isWordChar = (char: string) => /[\p{L}\p{N}]/u.test(char);
/** Two shell variables with a separator between them, the second one's dollar taken for a closing one. */
const joinsVariables = (source: string, next: string) => /^\w+[/:.-]$/.test(source) && /[A-Za-z_{]/.test(next);
/** What stands behind a formula's bracket is text; behind an escaped one of a regular expression often how many it takes. */
const isRepeated = (text: string, at: number) => /^(?:[+*](?!\*)|\{\d)/.test(text.slice(at, at + 2));

export function formulaSpans(text: string): FormulaSpan[] {
  const out: FormulaSpan[] = [];
  const code = /`[^`\n]+`/y;
  if (!text.includes("$") && !text.includes("\\") && !text.includes("[latex]")) return out;
  // A closing delimiter that isn't after one opening isn't after a later one either: looked for once, not once per opening.
  const missing = new Set<string>();
  let i = 0;
  while (i < text.length) {
    const char = text[i];
    if (char === "\\" && (text[i + 1] === "$" || text[i + 1] === "\\")) {
      i += 2;
      continue;
    }
    if (char === "`") {
      code.lastIndex = i;
      i += code.exec(text)?.[0].length ?? 1;
      continue;
    }
    if (char !== "$" && char !== "\\" && char !== "[") {
      i++;
      continue;
    }
    const at = i;
    const pair = PAIRS.find((p) => text.startsWith(p.open, at) && !missing.has(p.close));
    if (pair) {
      const from = i + pair.open.length;
      const close = text.indexOf(pair.close, from);
      const isRegExp = pair.open === "\\[" && text[i - 1] !== "*" && isRepeated(text, close + pair.close.length);
      if (close > from && text.slice(from, close).trim() && !isRegExp) {
        out.push({
          start: i,
          end: close + pair.close.length,
          source: text.slice(from, close).trim(),
          display: pair.display,
        });
        i = close + pair.close.length;
        continue;
      }
      if (close < 0) missing.add(pair.close);
      i += pair.open.length;
      continue;
    }
    const close = char === "$" && !missing.has("$") ? nextDollar(text, i + 1) : -1;
    if (close < 0) {
      if (char === "$") missing.add("$");
      i++;
      continue;
    }
    const opens = !isSpace(text.charAt(i + 1)) && !isWordChar(text.charAt(i - 1));
    const closes = !isSpace(text.charAt(close - 1)) && !/\d/.test(text.charAt(close + 1));
    const source = text.slice(i + 1, close);
    if (opens && closes && source && !source.includes("\n") && !joinsVariables(source, text.charAt(close + 1))) {
      out.push({ start: i, end: close + 1, source, display: false });
      i = close + 1;
    } else i++;
  }
  return out;
}

function nextDollar(text: string, from: number): number {
  for (let i = from; i < text.length; i++) {
    if (text[i] === "\\") i++;
    else if (text[i] === "$") return i;
  }
  return -1;
}

/** Same length, formulas replaced by "x": what looks like card syntax inside one doesn't count. */
export function maskFormulas(text: string): string {
  let out = "";
  let last = 0;
  for (const span of formulaSpans(text)) {
    out += text.slice(last, span.start) + "x".repeat(span.end - span.start);
    last = span.end;
  }
  return out + text.slice(last);
}
