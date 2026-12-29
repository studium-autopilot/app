/**
 * LaTeX formula → `Formula`, for the part of LaTeX that courses and AI assistants write: fractions, roots, scripts, sums and
 * integrals with bounds, accents, brackets that grow, matrices, cases and aligned equations, Greek and the usual signs. An unknown
 * command stays readable as its name; a formula whose braces, brackets or environments don't close gives null, and the caller shows
 * the source as it stands. Nothing a card says gets lost either way.
 */
import {
  FormulaError,
  fail,
  GAP_CLOSE,
  GAP_HIDDEN,
  GAP_OPEN,
  parseDelimiter,
  parseWords,
  peekCommand,
  rawBraces,
  skipSpace,
  type Cursor,
} from "./formulaCursor";
import { functionText, settleRoles, takesLimits } from "./formulaRoles";
import {
  ACCENTS,
  BIG_OPERATORS,
  DRAWN,
  ENVIRONMENTS,
  FUNCTIONS,
  GREEK,
  IGNORED,
  LETTER_SETS,
  LIMIT_FUNCTIONS,
  negated,
  ROLES,
  SPACES,
  SYMBOLS,
} from "./symbols";
import type { Formula, FormulaNode, SymbolFace, SymbolRole } from "./types";

const MAX_LENGTH = 4000;
const MAX_DEPTH = 40;
/** A few signs are enough for a table of a hundred thousand empty cells, and every cell is drawn. */
const MAX_CELLS = 400;

export function parseFormula(source: string): Formula | null {
  if (source.length > MAX_LENGTH) return null;
  const cursor: Cursor = { text: source, at: 0, depth: 0, cells: 0 };
  try {
    const rows = parseRows(cursor, () => cursor.at >= cursor.text.length);
    const only = rows.length === 1 && rows[0]?.length === 1 ? rows[0][0] : undefined;
    return only ?? [{ kind: "table", rows, align: "equation" }];
  } catch (error) {
    if (error instanceof FormulaError) return null;
    throw error;
  }
}

const symbol = (text: string, role: SymbolRole = "ord", face: SymbolFace = "upright"): FormulaNode => ({
  kind: "symbol",
  text,
  role,
  face,
});

/** Rows between `\\`, cells between `&`, up to `done`. */
function parseRows(c: Cursor, done: () => boolean): Formula[][] {
  const rows: Formula[][] = [[]];
  for (;;) {
    const cell = parseItems(c, () => done() || c.text[c.at] === "&" || peekCommand(c) === "\\");
    rows[rows.length - 1]?.push(cell);
    if (done()) break;
    if (c.text[c.at] === "&") c.at++;
    else {
      c.at += 2;
      rows.push([]);
    }
  }
  const last = rows[rows.length - 1];
  if (rows.length > 1 && last?.length === 1 && !last[0]?.length) rows.pop();
  c.cells += rows.length * Math.max(...rows.map((row) => row.length));
  if (c.cells > MAX_CELLS) fail();
  return rows;
}

function parseItems(c: Cursor, done: () => boolean): Formula {
  if (++c.depth > MAX_DEPTH) fail();
  const items: Formula = [];
  for (;;) {
    skipSpace(c);
    if (done()) break;
    if (c.at >= c.text.length) fail();
    const char = c.text[c.at];
    if (char === "^" || char === "_") {
      const base = items.pop();
      items.push(parseScripts(c, base ? [base] : []));
    } else if (char === "'") {
      let marks = "";
      for (; c.text[c.at] === "'"; c.at++) marks += "′";
      items.push(symbol(marks));
    } else {
      const node = parseAtom(c);
      if (node) items.push(node);
    }
  }
  c.depth--;
  return settleRoles(items);
}

function parseScripts(c: Cursor, base: Formula): FormulaNode {
  let above: Formula | null = null;
  let below: Formula | null = null;
  for (;;) {
    skipSpace(c);
    const char = c.text[c.at];
    if (char === "'") {
      c.at++;
      above = [...(above ?? []), symbol("′")];
    } else if (char === "^" || char === "_") {
      c.at++;
      const value = parseArgument(c, true);
      if (char === "^") above = [...(above ?? []), ...value];
      else if (below) fail();
      else below = value;
    } else break;
  }
  return { kind: "script", base, above, below, limits: takesLimits(base[0]) };
}

/**
 * `{…}`, one command or one character: `\frac12` is a half. A script takes the whole number (`x^10`), which is what a card that
 * leaves out the braces means.
 */
function parseArgument(c: Cursor, wholeNumber = false): Formula {
  skipSpace(c);
  const char = c.text.charAt(c.at);
  if (!char) fail();
  if (char === "{") return parseBraces(c);
  if (/\d/.test(char) && !wholeNumber) {
    c.at++;
    return [symbol(char)];
  }
  if (++c.depth > MAX_DEPTH) fail();
  const node = parseAtom(c);
  const value = node ? [node] : parseArgument(c, wholeNumber);
  c.depth--;
  return value;
}

function parseBraces(c: Cursor): Formula {
  c.at++;
  const items = parseItems(c, () => c.text[c.at] === "}");
  c.at++;
  return items;
}

function parseAtom(c: Cursor): FormulaNode | null {
  const char = c.text[c.at] ?? "";
  if (char === "\\") return parseCommand(c);
  if (char === "{") return { kind: "group", items: parseBraces(c) };
  if (char === "}" || char === "&" || char === GAP_CLOSE) fail();
  if (char === GAP_OPEN) {
    c.at++;
    const items = parseItems(c, () => c.text[c.at] === GAP_CLOSE);
    c.at++;
    return { kind: "gap", items, hidden: false };
  }
  if (char === GAP_HIDDEN) {
    const close = c.text.indexOf(GAP_CLOSE, c.at);
    if (close < 0) fail();
    const words = c.text.slice(c.at + 1, close);
    c.at = close + 1;
    return { kind: "gap", items: [{ kind: "words", text: words }], hidden: true };
  }
  if (/\d/.test(char)) {
    // "3,5" and "1.000" are one number; a list "1, 2" isn't.
    const number = /^\d+(?:[.,]\d+)*/.exec(c.text.slice(c.at, c.at + 60))?.[0] ?? char;
    c.at += number.length;
    return symbol(number);
  }
  const point = String.fromCodePoint(c.text.codePointAt(c.at) ?? 0);
  c.at += point.length;
  if (ROLES[point]) return symbol(DRAWN[point] ?? point, ROLES[point]);
  return symbol(point, "ord", /\p{L}/u.test(point) ? "italic" : "upright");
}

function parseCommand(c: Cursor): FormulaNode | null {
  const name = peekCommand(c) ?? "";
  if (!name) return fail();
  c.at += name.length + 1;
  const space = SPACES.get(name);
  if (space !== undefined) return { kind: "space", width: space };
  if (IGNORED.has(name)) return null;
  const greek = GREEK.get(name);
  if (greek) return symbol(greek, "ord", "italic");
  const known = SYMBOLS.get(name);
  if (known) return symbol(known.text, known.role);
  const big = BIG_OPERATORS.get(name);
  if (big) return symbol(big.text, "op");
  if (FUNCTIONS.has(name) || LIMIT_FUNCTIONS.has(name)) return symbol(functionText(name), "op");
  const mark = ACCENTS.get(name);
  if (mark) return { kind: "accent", mark, body: parseArgument(c) };
  const letters = LETTER_SETS.get(name);
  if (letters) return { kind: "group", items: restyle(parseArgument(c), (text) => letters[text] ?? text, "upright") };
  return parseStructure(c, name);
}

function restyle(items: Formula, letter: (text: string) => string, face: SymbolFace): Formula {
  return items.map((node): FormulaNode => {
    if (node.kind === "symbol") return { ...node, text: letter(node.text), face };
    return node.kind === "group" ? { ...node, items: restyle(node.items, letter, face) } : node;
  });
}

const same = (text: string) => text;

function parseStructure(c: Cursor, name: string): FormulaNode | null {
  switch (name) {
    case "frac":
    case "dfrac":
    case "tfrac":
    case "cfrac":
      return { kind: "fraction", top: parseArgument(c), bottom: parseArgument(c), bar: true };
    case "binom":
    case "dbinom":
    case "tbinom": {
      const body: Formula = [{ kind: "fraction", top: parseArgument(c), bottom: parseArgument(c), bar: false }];
      return { kind: "fence", open: "(", close: ")", body };
    }
    case "sqrt": {
      skipSpace(c);
      let index: Formula | null = null;
      if (c.text[c.at] === "[") {
        c.at++;
        index = parseItems(c, () => c.text[c.at] === "]");
        c.at++;
      }
      return { kind: "root", index, body: parseArgument(c) };
    }
    case "text":
    case "textrm":
    case "textit":
    case "textbf":
    case "textnormal":
    case "mbox":
      return parseWords(c);
    case "operatorname":
    case "operatorname*":
      return symbol(
        rawBraces(c)
          .replace(/\\[,;: ]/g, " ")
          .trim(),
        "op",
      );
    case "mathrm":
    case "mathsf":
    case "mathtt":
      return { kind: "group", items: restyle(parseArgument(c), same, "upright") };
    case "mathbf":
    case "boldsymbol":
    case "bm":
      return { kind: "group", items: restyle(parseArgument(c), same, "bold") };
    case "mathit":
      return { kind: "group", items: restyle(parseArgument(c), same, "italic") };
    case "overset":
    case "stackrel": {
      const above = parseArgument(c);
      return { kind: "script", base: parseArgument(c), above, below: null, limits: true };
    }
    case "underset": {
      const below = parseArgument(c);
      return { kind: "script", base: parseArgument(c), above: null, below, limits: true };
    }
    case "underbrace":
    case "overbrace": {
      const base: Formula = [
        { kind: "accent", mark: name === "underbrace" ? "underline" : "bar", body: parseArgument(c) },
      ];
      skipSpace(c);
      const scripts = c.text[c.at] === "_" || c.text[c.at] === "^" ? parseScripts(c, base) : null;
      return scripts?.kind === "script" ? { ...scripts, limits: true } : { kind: "group", items: base };
    }
    case "not": {
      const [node, ...rest] = parseArgument(c);
      return node?.kind === "symbol" && !rest.length ? { ...node, text: negated(node.text) } : fail();
    }
    case "pmod":
      return { kind: "group", items: [symbol("("), symbol("mod", "op"), ...parseArgument(c), symbol(")")] };
    case "left":
      return parseFence(c);
    case "right":
    case "end":
      return fail();
    case "begin":
      return parseEnvironment(c);
    case "|":
      return symbol("‖");
    default:
      // `\%`, `\{`, `\$` … are the character; an unknown command keeps its name.
      if (name === "{") return symbol(name, "open");
      if (name === "}") return symbol(name, "close");
      return symbol(/^[A-Za-z]/.test(name) ? `\\${name}` : name);
  }
}

function parseFence(c: Cursor): FormulaNode {
  const open = parseDelimiter(c);
  const body = parseItems(c, () => peekCommand(c) === "right");
  c.at += "\\right".length;
  return { kind: "fence", open, close: parseDelimiter(c), body };
}

function parseEnvironment(c: Cursor): FormulaNode {
  const name = rawBraces(c).replace(/\*$/, "");
  const environment = ENVIRONMENTS[name];
  if (!environment) return fail();
  if (name === "array") rawBraces(c);
  if (++c.depth > MAX_DEPTH) fail();
  const rows = parseRows(c, () => peekCommand(c) === "end");
  c.depth--;
  c.at += "\\end".length;
  if (rawBraces(c).replace(/\*$/, "") !== name) fail();
  const table: FormulaNode = { kind: "table", rows, align: environment.align };
  return environment.open || environment.close
    ? { kind: "fence", open: environment.open, close: environment.close, body: [table] }
    : table;
}
