/**
 * A line of words and formulas as the pieces it may break between: after a space, and inside a formula after a relation or a binary
 * sign, as TeX breaks one. What stands together without a space stays together ("$n$-te", "($x$)", "$y$,").
 */
import type { Formula, FormulaNode, RichPart } from "@studium-autopilot/core";
import { roleOf } from "./formulaBox";

type TextPart = Extract<RichPart, { kind: "text" }>;
export interface FormulaPiece {
  kind: "formula";
  formula: Formula;
  gap: RichPart["gap"];
  /** The formula it was cut from: a gap's mark is as tall behind each of its pieces. */
  whole: Formula;
}
export type UnitPart = TextPart | FormulaPiece;

export interface RichUnit {
  parts: UnitPart[];
  /** A space follows. */
  space: boolean;
}

export function richUnits(parts: readonly RichPart[]): RichUnit[] {
  const units: RichUnit[] = [];
  let current: UnitPart[] = [];
  const close = (space: boolean) => {
    if (current.length) units.push({ parts: current, space });
    else if (space && units.length) units[units.length - 1]!.space = true;
    current = [];
  };
  for (const part of parts) {
    if (part.kind === "text") {
      for (const piece of part.text.split(/(\s+)/)) {
        if (!piece) continue;
        if (/^\s/.test(piece)) close(true);
        else current.push({ ...part, text: piece });
      }
      continue;
    }
    breakable(part.formula).forEach((formula, i) => {
      if (i > 0) close(false);
      current.push({ kind: "formula", formula, gap: part.gap, whole: part.formula });
    });
  }
  close(false);
  return units;
}

/** The formula cut after each relation and binary sign; the space that belonged there stays with the piece before it. */
export function breakable(formula: Formula): Formula[] {
  const pieces: Formula[] = [];
  let piece: FormulaNode[] = [];
  formula.forEach((node, i) => {
    piece.push(node);
    const role = roleOf(node);
    if ((role !== "rel" && role !== "bin") || i === formula.length - 1) return;
    piece.push({ kind: "space", width: role === "rel" ? 0.28 : 0.22 });
    pieces.push(piece);
    piece = [];
  });
  return piece.length ? [...pieces, piece] : pieces;
}
