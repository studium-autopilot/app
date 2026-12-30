/**
 * How tall each part of a formula is, over and under its baseline, worked out from the letter size alone: React Native has no
 * baseline to align boxes by, so `FormulaView` places every box with these numbers and needs no measuring on screen. Widths are
 * estimates, only for deciding what has to scroll. The proportions follow TeX's.
 */
import type { Formula, FormulaNode, SymbolRole } from "@studium-autopilot/core";

export interface Box {
  /** Above and below the baseline, in points. */
  up: number;
  down: number;
  width: number;
}

export interface FormulaStyle {
  /** Letter size in points. */
  size: number;
  /** On a line of its own: larger operators with their bounds over and under them, fractions at full size. */
  display: boolean;
}

/** In em. The line a glyph is drawn in and its baseline from the line's top; what letters take of it. */
export const GLYPH = { line: 1.2, baseline: 0.94, up: 0.72, down: 0.22 };
/** Fraction bars and tall brackets centre on this height over the baseline. */
export const AXIS = 0.26;
/** The middle of a glyph that stands on the axis (brackets, ∑), from its line's middle, in em. */
export const AXIS_SHIFT = GLYPH.baseline - AXIS - GLYPH.line / 2;
const SMALLEST = 9;
const ROW_GAP = 0.4;
export const FRACTION_GAP = 0.14;
export const LIMIT_GAP = 0.1;
export const ROOT = { width: 0.62, over: 0.16 };
/** Space round a fraction, in em, so its bar doesn't touch its neighbour. */
export const FRACTION_SIDE = 0.12;

/** What a sign raised beside a leaning letter (f′, f²) keeps off its hook, in em. */
const LEAN = 0.14;

export const rule = (size: number) => Math.max(1, size * 0.055);
export const scriptStyle = ({ size }: FormulaStyle): FormulaStyle => ({
  size: Math.max(Math.min(SMALLEST, size), size * 0.7),
  display: false,
});
export const fractionStyle = ({ size, display }: FormulaStyle): FormulaStyle => ({
  size: display ? size : Math.max(Math.min(SMALLEST, size), size * 0.8),
  display: false,
});
export const operatorScale = (style: FormulaStyle) => (style.display ? 1.6 : 1.2);

const BIG = /^[∑∏∐⋃⋂⋁⋀∫∬∭∮]$/;
export const isBigOperator = (node: FormulaNode) => node.kind === "symbol" && node.role === "op" && BIG.test(node.text);
/** Letters without a stem: their accent sits lower. */
const SHORT = /^[acemnopqrsuvwxyzαγεηικμνοπρστυχω]$/;
export const isShort = (items: Formula) =>
  items.length === 1 && items[0]?.kind === "symbol" && SHORT.test(items[0].text);

export function roleOf(node: FormulaNode | undefined): SymbolRole {
  if (node?.kind === "symbol" || node?.kind === "group") return node.role ?? "ord";
  return node?.kind === "script" ? roleOf(node.base[0]) : "ord";
}

/** A slanted letter with a hook to the right, or a script that ends in one: what follows it upright would touch it. */
function leansOver(node: FormulaNode | undefined): boolean {
  if (node?.kind === "symbol") return node.face === "italic" && /[fVWTYF]$/.test(node.text);
  if (node?.kind !== "script") return false;
  const last = node.above ?? node.below ?? node.base;
  return leansOver(last[last.length - 1]);
}

/** What a formula keeps off the word before it, in em: the hook of a slanted f or j reaches back over the space between them. */
export const spaceBefore = ([first]: Formula) => {
  const letter = first?.kind === "script" ? first.base[0] : first;
  return letter?.kind === "symbol" && letter.face === "italic" && /^[fj]/.test(letter.text) ? 0.12 : 0;
};

/** Space between two neighbours in em: round relations and binary signs, after a comma and a function's name; little in scripts. */
export function spaceBetween(left: FormulaNode | undefined, right: FormulaNode, small: boolean): number {
  // A written space (`\\,`, `\\quad`, a line's break) is all the space there is.
  if (!left || left.kind === "space" || right.kind === "space") return 0;
  const [a, b] = [roleOf(left), roleOf(right)];
  if (a === "rel" || b === "rel") return small ? 0.1 : 0.28;
  if (a === "bin" || b === "bin") return small ? 0.05 : 0.22;
  if (a === "punct") return 0.17;
  if (leansOver(left) && (b === "open" || b === "close" || right.kind === "fence")) return 0.1;
  if (leansOver(left) && right.kind === "symbol" && right.text.startsWith("′")) return LEAN;
  if (a === "op") return b === "open" || right.kind === "fence" ? 0.03 : 0.17;
  return b === "op" ? 0.17 : 0;
}

export function rowBox(items: Formula, style: FormulaStyle, small = false): Box {
  const box: Box = { up: GLYPH.up * style.size, down: GLYPH.down * style.size, width: 0 };
  items.forEach((node, i) => {
    const one = nodeBox(node, style);
    box.up = Math.max(box.up, one.up);
    box.down = Math.max(box.down, one.down);
    box.width += one.width + spaceBetween(items[i - 1], node, small) * style.size;
  });
  return box;
}

export const heightOf = (box: Pick<Box, "up" | "down">) => box.up + box.down;

/** A box of `height` that stands centred on the axis. */
const onAxis = (height: number, width: number, size: number): Box => ({
  up: height / 2 + AXIS * size,
  down: height / 2 - AXIS * size,
  width,
});

export interface ScriptPlace {
  /** The baselines of the raised and lowered part, from the base's. */
  raise: number;
  drop: number;
}

export function scriptPlace(base: Box, above: Box | null, below: Box | null, size: number): ScriptPlace {
  const small = scriptStyle({ size, display: false }).size;
  let raise = base.up - 0.44 * small;
  let drop = Math.max(0.18 * size, base.down - 0.04 * size);
  if (above && below) {
    const missing = 0.1 * size - (raise - above.down - (below.up - drop));
    if (missing > 0) {
      raise += missing / 2;
      drop += missing / 2;
    }
  }
  return { raise, drop };
}

/** What is raised beside a letter that leans over its place (f²) keeps off its hook. */
export const upperShift = (base: Formula, size: number) => (leansOver(base[base.length - 1]) ? LEAN * size : 0);

/** Between two columns, in em: an equation's sides stand close to their sign. */
export const columnGap = (align: Extract<FormulaNode, { kind: "table" }>["align"]) => (align === "equation" ? 0.28 : 1);

/**
 * Its rows' heights, the gap between two, and its width: each column as wide as its widest cell, as `FormulaView` sets them. Every
 * cell is measured once, or tables inside tables would take twice as long at each level.
 */
export function tablePlace({ rows, align }: Extract<FormulaNode, { kind: "table" }>, style: FormulaStyle) {
  const cells = rows.map((row) => row.map((cell) => rowBox(cell, style)));
  const columns = Math.max(...cells.map((row) => row.length));
  let width = (columns - 1) * columnGap(align) * style.size;
  for (let i = 0; i < columns; i++) width += Math.max(...cells.map((row) => row[i]?.width ?? 0));
  const heights = cells.map((row) => ({
    up: Math.max(...row.map((cell) => cell.up)),
    down: Math.max(...row.map((cell) => cell.down)),
  }));
  return { heights, gap: ROW_GAP * style.size, width };
}

export const indexStyle = (style: FormulaStyle): FormulaStyle => ({
  size: scriptStyle(style).size * 0.85,
  display: false,
});

/** A root's box with the tops of its parts: a tall index (`\\sqrt[\\frac{a}{b}]{x}`) stands higher than the root and moves it down. */
export function rootPlace(node: Extract<FormulaNode, { kind: "root" }>, style: FormulaStyle) {
  const { size } = style;
  const body = rowBox(node.body, style);
  const own = heightOf(body) + ROOT.over * size + rule(size);
  const index = node.index ? rowBox(node.index, indexStyle(style)) : null;
  const indexTop = index ? own - 0.62 * size - heightOf(index) : 0;
  const rootTop = Math.max(0, -indexTop);
  return {
    up: own - body.down + rootTop,
    down: body.down,
    width: body.width + ROOT.width * size + (index ? Math.max(0.3 * size, index.width - 0.24 * size) : 0),
    height: own,
    rootTop,
    indexTop: Math.max(0, indexTop),
  };
}

export function nodeBox(node: FormulaNode, style: FormulaStyle): Box {
  const { size } = style;
  switch (node.kind) {
    case "symbol": {
      if (isBigOperator(node)) return onAxis(operatorScale(style) * size, operatorScale(style) * size * 0.75, size);
      return { up: GLYPH.up * size, down: GLYPH.down * size, width: [...node.text].length * size * 0.56 };
    }
    case "words":
      return { up: GLYPH.up * size, down: GLYPH.down * size, width: node.text.length * size * 0.52 };
    case "space":
      return { up: 0, down: 0, width: node.width * size };
    case "group":
    case "gap":
      return rowBox(node.items, style);
    case "fraction": {
      const inner = fractionStyle(style);
      const [top, bottom] = [rowBox(node.top, inner), rowBox(node.bottom, inner)];
      const half = rule(size) / 2 + FRACTION_GAP * size;
      return {
        up: AXIS * size + half + heightOf(top),
        down: half + heightOf(bottom) - AXIS * size,
        width: Math.max(top.width, bottom.width) + 2 * FRACTION_SIDE * size,
      };
    }
    case "root": {
      const { up, down, width } = rootPlace(node, style);
      return { up, down, width };
    }
    case "script":
      return scriptBox(node, style);
    case "accent": {
      const body = rowBox(node.body, style);
      if (node.mark === "underline") return { ...body, down: body.down + rule(size) + 0.06 * size };
      const lift = isShort(node.body) ? 0 : 0.2 * size;
      return { ...body, up: body.up + lift };
    }
    case "fence": {
      const body = rowBox(node.body, style);
      const half = Math.max(body.up - AXIS * size, body.down + AXIS * size, 0.5 * size);
      return onAxis(2 * half, body.width + size * 0.9, size);
    }
    case "table": {
      const { heights, gap, width } = tablePlace(node, style);
      const height = heights.reduce((sum, row) => sum + heightOf(row), gap * (heights.length - 1));
      return onAxis(height, width, size);
    }
  }
}

function scriptBox(node: Extract<FormulaNode, { kind: "script" }>, style: FormulaStyle): Box {
  const { size } = style;
  const base = rowBox(node.base, style);
  const inner = scriptStyle(style);
  const above = node.above ? rowBox(node.above, inner, true) : null;
  const below = node.below ? rowBox(node.below, inner, true) : null;
  if (node.limits && style.display) {
    const gap = LIMIT_GAP * size;
    return {
      up: base.up + (above ? gap + heightOf(above) : 0),
      down: base.down + (below ? gap + heightOf(below) : 0),
      width: Math.max(base.width, above?.width ?? 0, below?.width ?? 0),
    };
  }
  const { raise, drop } = scriptPlace(base, above, below, size);
  // A tall lowered part reaches over the base too, a tall raised one under it.
  return {
    up: Math.max(base.up, above ? raise + above.up : 0, below ? below.up - drop : 0),
    down: Math.max(base.down, below ? drop + below.down : 0, above ? above.down - raise : 0),
    width: base.width + Math.max(above ? above.width + upperShift(node.base, size) : 0, below?.width ?? 0),
  };
}

/**
 * Its middle to `line` over the baseline, the middle of the letters beside it: a row of words and formulas centres on one line.
 * `within`: the box whose height it fills, a gap's whole formula for one of its pieces, so the mark behind them runs on evenly.
 */
export function centredOn(line: number, { up, down }: Box, within: Box = { up, down, width: 0 }) {
  const half = Math.max(up - line, down + line, within.up - line, within.down + line);
  return { paddingTop: half - (up - line), paddingBottom: half - (down + line) };
}
