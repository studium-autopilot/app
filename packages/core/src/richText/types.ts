/**
 * Text with formulas and light emphasis, as a card holds it (`parse.ts`). Pure data: the app draws it, and `plain.ts` writes it on
 * one line for lists, search and screen readers.
 */

/** How a symbol stands beside its neighbours: relations and binary signs get space around them, an operator before its argument. */
export type SymbolRole = "ord" | "bin" | "rel" | "op" | "open" | "close" | "punct";

export type SymbolFace = "italic" | "upright" | "bold";

export type AccentMark = "bar" | "hat" | "tilde" | "vec" | "dot" | "ddot" | "underline";

export type FormulaNode =
  | { kind: "symbol"; text: string; role: SymbolRole; face: SymbolFace }
  /** Words inside a formula (`\text{…}`), set as the text around it. */
  | { kind: "words"; text: string }
  /** In em. */
  | { kind: "space"; width: number }
  /** `role`: what it is to its neighbours when not a plain part, for a name in pieces. */
  | { kind: "group"; items: Formula; role?: SymbolRole }
  /** `bar` false: a binomial's two rows without the line. */
  | { kind: "fraction"; top: Formula; bottom: Formula; bar: boolean }
  | { kind: "root"; body: Formula; index: Formula | null }
  /** `limits`: over and under the base (a sum's), else at its right corners. */
  | { kind: "script"; base: Formula; above: Formula | null; below: Formula | null; limits: boolean }
  | { kind: "accent"; mark: AccentMark; body: Formula }
  /** Brackets as tall as what they hold; an empty string draws none. */
  | { kind: "fence"; open: string; close: string; body: Formula }
  | { kind: "table"; rows: Formula[][]; align: "center" | "left" | "equation" }
  /** A cloze card's active gap; `hidden`: its place is shown, not its answer. */
  | { kind: "gap"; items: Formula; hidden: boolean };

export type Formula = FormulaNode[];

export interface TextStyleMarks {
  bold: boolean;
  italic: boolean;
  code: boolean;
  /** Inside a cloze card's active gap: its answer, or what stands for it while hidden. */
  gap: GapPart;
}

export type GapPart = "answer" | "hidden" | null;

export type RichPart =
  | ({ kind: "text"; text: string } & TextStyleMarks)
  | { kind: "formula"; formula: Formula; source: string; gap: GapPart };

export type RichLine =
  | { kind: "line"; parts: RichPart[] }
  /** `$$…$$`: a formula on a line of its own. */
  | { kind: "display"; formula: Formula; source: string; gap: GapPart };
