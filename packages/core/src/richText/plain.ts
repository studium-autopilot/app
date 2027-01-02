/**
 * Rich text on one line of plain characters, for lists, search and screen readers: "$\frac{1}{n}\sum_{i=1}^{n} x_i$" reads
 * "1/n ∑ᵢ₌₁ⁿ xᵢ". Text without a formula or emphasis comes back as it is.
 */
import { parseRichText } from "./parse";
import type { Formula, FormulaNode, RichLine } from "./types";

export function plainRichText(text: string): string {
  return /[$\\*`[]/.test(text) ? plainLines(parseRichText(text)) : text;
}

export function plainLines(lines: readonly RichLine[]): string {
  return lines
    .map((line) =>
      line.kind === "display"
        ? plainFormula(line.formula)
        : line.parts.map((part) => (part.kind === "text" ? part.text : plainFormula(part.formula))).join(""),
    )
    .join("\n");
}

const RAISED = script(
  "0123456789+−=()nixabcdefghjklmoprstuvwyzTβγδ′∗",
  "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱˣᵃᵇᶜᵈᵉᶠᵍʰʲᵏˡᵐᵒᵖʳˢᵗᵘᵛʷʸᶻᵀᵝᵞᵟ′*",
);
const LOWERED = script("0123456789+−=()aehijklmnoprstuvxβγρφχ", "₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓᵦᵧᵨᵩᵪ");
function script(from: string, to: string): ReadonlyMap<string, string> {
  const target = [...to];
  return new Map([...from].map((char, i) => [char, target[i] ?? char]));
}

export function plainFormula(items: Formula): string {
  let out = "";
  let last: FormulaNode | undefined;
  for (const node of items) {
    let text = plainNode(node);
    // "1/2 x", not "1/2x", which reads as a fraction over 2x; "x 1/2" likewise.
    if ((isBar(last) || isBar(node)) && /[\p{L}\p{N}]$/u.test(out) && /^[\p{L}\p{N}]/u.test(text)) text = ` ${text}`;
    last = node;
    const spaced = node.kind === "symbol" && (node.role === "rel" || node.role === "bin");
    if (spaced) out = `${out.trimEnd()} ${text} `;
    else if (node.kind === "symbol" && node.role === "punct") out += `${text} `;
    else if (isOperator(node)) out = `${/[\s([{|]$/.test(out) || !out ? out : `${out} `}${text} `;
    else if (node.kind === "symbol" && node.role === "open") out = `${out.replace(/([\p{L}\]]) $/u, "$1")}${text}`;
    else out += text;
  }
  return out.replace(/ {2,}/g, " ").trim();
}

const isBar = (node: FormulaNode | undefined) => node?.kind === "fraction" && node.bar;

const isOperator = (node: FormulaNode): boolean =>
  node.kind === "symbol" || node.kind === "group"
    ? node.role === "op"
    : node.kind === "script" && node.base.length === 1 && node.base[0] !== undefined && isOperator(node.base[0]);

/** One thing where the bar or the root over it is gone: a number, a letter with its scripts, a bracket. */
function isOne(items: Formula): boolean {
  const [node] = items;
  if (items.length !== 1 || !node) return items.length === 0;
  if (node.kind === "group" || node.kind === "gap") return isOperator(node) || isOne(node.items);
  if (node.kind === "script") return isOne(node.base);
  return node.kind === "symbol" || node.kind === "words" || node.kind === "fence" || node.kind === "accent";
}

/** Already in one pair of brackets, typed as characters: "(a + b)", not "(a)(b)". */
function isBracketed(items: Formula): boolean {
  let depth = 0;
  return items.every((node, i) => {
    if (node.kind === "symbol" && /^[([{]$/.test(node.text)) depth++;
    else if (node.kind === "symbol" && /^[)\]}]$/.test(node.text)) depth--;
    return depth > 0 || (depth === 0 && i > 0 && i === items.length - 1);
  });
}

/** In brackets unless it reads as one thing: "1/(2x)" and "√(ab)", but "1/x". */
const wrapped = (items: Formula) =>
  isOne(items) || isBracketed(items) ? plainFormula(items) : `(${plainFormula(items)})`;

/** What stands over a bar needs brackets only where it has parts of its own: "2x/3", "(a + b)/2". */
function numerator(items: Formula): string {
  const text = plainFormula(items);
  return /[\s/]/.test(text) ? `(${text})` : text;
}

/**
 * A space that was written, not one set round a sign: "\text{a b}", "\limsup". Read from the letters and never from a part's own
 * text: working that out again here would take twice as long at each level of scripts in scripts.
 */
const holdsSpace = (items: Formula) => /\S\s+\S/.test(written(items));

function written(items: Formula): string {
  return items.map(writtenNode).join("");
}

function writtenNode(node: FormulaNode): string {
  switch (node.kind) {
    case "symbol":
    case "words":
      return node.text;
    case "space":
      return node.width > 0.2 ? " " : "";
    case "group":
    case "gap":
      return written(node.items);
    case "fence":
    case "accent":
    case "root":
      return written(node.body);
    case "script":
      return written([...node.base, ...(node.below ?? []), ...(node.above ?? [])]);
    case "fraction":
      return written([...node.top, ...node.bottom]);
    case "table":
      return node.rows.map((row) => row.map(written).join(" ")).join(" ");
  }
}

function scripted(items: Formula, letters: ReadonlyMap<string, string>, sign: string): string {
  const text = plainFormula(items);
  const chars = [...text.replace(/\s/g, "")];
  if (!holdsSpace(items) && chars.every((char) => letters.has(char)))
    return chars.map((char) => letters.get(char)).join("");
  return `${sign}${chars.length > 1 ? `(${text})` : text}`;
}

const MARKS = {
  bar: "\u0304",
  hat: "\u0302",
  tilde: "\u0303",
  vec: "\u20D7",
  dot: "\u0307",
  ddot: "\u0308",
  underline: "\u0332",
};

/** The space at a group's end that belongs to its words: "a\text{ und {{c1::b}}}" is "a und b". */
const endsWithSpace = (node: FormulaNode | undefined, at: RegExp) =>
  node?.kind === "words" && at.test(node.text) ? " " : "";

function plainNode(node: FormulaNode): string {
  switch (node.kind) {
    case "symbol":
    case "words":
      return node.text;
    case "space":
      return node.width > 0.2 ? " " : "";
    case "group":
      return `${endsWithSpace(node.items[0], /^\s/)}${plainFormula(node.items)}${endsWithSpace(node.items.at(-1), /\s$/)}`;
    case "gap":
      return plainFormula(node.items);
    case "fraction":
      return node.bar
        ? `${numerator(node.top)}/${wrapped(node.bottom)}`
        : `${plainFormula(node.top)} ∣ ${plainFormula(node.bottom)}`;
    case "root":
      return `${node.index ? scripted(node.index, RAISED, "") : ""}√${wrapped(node.body)}`;
    case "script": {
      const below = node.below ? scripted(node.below, LOWERED, "_") : "";
      const above = node.above ? scripted(node.above, RAISED, "^") : "";
      const [only] = node.base;
      const base = node.base.length === 1 && only?.kind === "fence" ? plainNode(only) : wrapped(node.base);
      return `${base}${below}${above}`;
    }
    case "accent": {
      const text = plainFormula(node.body);
      // Over several characters the mark stands on their bracket: "(A ∪ B)̄" is not "A ∪ B".
      return ([...text].length === 1 ? text : `(${text})`) + MARKS[node.mark];
    }
    case "fence":
      return `${node.open}${plainFormula(node.body)}${node.close}`;
    case "table":
      return node.rows.map((row) => row.map(plainFormula).join(node.align === "equation" ? " " : ", ")).join("; ");
  }
}
