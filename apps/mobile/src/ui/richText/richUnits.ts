/**
 * A line of words and formulas as the pieces it may break between: after a space, and inside a formula after a relation or a binary
 * sign, as TeX breaks one, or after a wide space, which parts two formulas. What stands together without a space stays together
 * ("$n$-te", "($x$)", "$y$,").
 */
import type { Formula, FormulaNode, RichPart } from "@studium-autopilot/core";
import { roleOf, spaceBetween } from "./formulaBox";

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

/** Where a line may break: at a space, but not at one that holds its neighbours together ("10\u00a0kg"). */
const BREAKS = /([^\S\u00a0\u2007\u202f\ufeff]+)/;
/** In code only at a single space: a wider one is part of what the code says. */
const CODE_BREAKS = /(?<=\S)( )(?=\S)/;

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
      part.text.split(part.code ? CODE_BREAKS : BREAKS).forEach((piece, i) => {
        // The odd ones are the breaks themselves.
        if (i % 2) close(true);
        else if (piece) current.push({ ...part, text: piece });
      });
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

/** In em: `\\quad` and wider stand between two formulas on one line ("y = x, \\quad z = 1"). */
const WIDE_SPACE = 1;

/**
 * The formula cut after each relation and binary sign and after each wide space; the space there, written or a sign's own, stays
 * with the piece before.
 */
export function breakable(formula: Formula): Formula[] {
  const pieces: Formula[] = [];
  let piece: FormulaNode[] = [];
  formula.forEach((node, i) => {
    piece.push(node);
    const next = formula[i + 1];
    if (!next || next.kind === "space") return;
    if (node.kind === "space" && node.width >= WIDE_SPACE && piece.some((one) => one.kind !== "space")) {
      pieces.push(piece);
      piece = [];
      return;
    }
    const role = roleOf(piece.findLast((one) => one.kind !== "space"));
    if (role !== "rel" && role !== "bin") return;
    const width = spaceBetween(node, next, false);
    if (width) piece.push({ kind: "space", width });
    pieces.push(piece);
    piece = [];
  });
  return piece.length ? [...pieces, piece] : pieces;
}
