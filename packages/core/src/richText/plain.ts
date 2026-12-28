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
  for (const node of items) {
    const text = plainNode(node);
    const spaced = node.kind === "symbol" && (node.role === "rel" || node.role === "bin");
    if (spaced) out = `${out.trimEnd()} ${text} `;
    else if (node.kind === "symbol" && node.role === "punct") out += `${text} `;
    else if (isOperator(node)) out = `${/[\s([{|]$/.test(out) || !out ? out : `${out} `}${text} `;
    else if (node.kind === "symbol" && node.role === "open") out = `${out.replace(/(\p{L}) $/u, "$1")}${text}`;
    else out += text;
  }
  return out.replace(/ {2,}/g, " ").trim();
}

const isOperator = (node: FormulaNode): boolean =>
  node.kind === "symbol"
    ? node.role === "op"
    : node.kind === "script" && node.base.length === 1 && node.base[0] !== undefined && isOperator(node.base[0]);

/** In brackets unless it reads as one thing: "(a + b)/2" but "x/2". */
function wrapped(items: Formula): string {
  const text = plainFormula(items);
  return /[\s/]/.test(text) ? `(${text})` : text;
}

function scripted(items: Formula, letters: ReadonlyMap<string, string>, sign: string): string {
  const text = plainFormula(items);
  const chars = [...text.replace(/\s/g, "")];
  if (chars.every((char) => letters.has(char))) return chars.map((char) => letters.get(char)).join("");
  return `${sign}${chars.length > 1 ? `(${text})` : text}`;
}

const MARKS = {
  bar: "\u0304",
  hat: "\u0302",
  tilde: "\u0303",
  vec: "\u20D7",
  dot: "\u0307",
  ddot: "\u0308",
  underline: "",
};

function plainNode(node: FormulaNode): string {
  switch (node.kind) {
    case "symbol":
    case "words":
      return node.text;
    case "space":
      return node.width > 0.2 ? " " : "";
    case "group":
    case "gap":
      return plainFormula(node.items);
    case "fraction":
      return node.bar
        ? `${wrapped(node.top)}/${wrapped(node.bottom)}`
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
      return [...text].length === 1 ? text + MARKS[node.mark] : text;
    }
    case "fence":
      return `${node.open}${plainFormula(node.body)}${node.close}`;
    case "table":
      return node.rows.map((row) => row.map(plainFormula).join(node.align === "equation" ? " " : ", ")).join("; ");
  }
}
