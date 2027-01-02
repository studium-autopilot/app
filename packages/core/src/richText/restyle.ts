/** Letters set in another style (`\mathbf`, `\mathbb`, …), wherever they stand in what the command applies to. */
import type { Formula, FormulaNode, SymbolFace } from "./types";

type SymbolNode = Extract<FormulaNode, { kind: "symbol" }>;
/** `raised`: it stands in a script. */
type Change = (node: SymbolNode, raised: boolean) => SymbolNode;

export const withFace = (items: Formula, face: SymbolFace) => restyle(items, (node) => ({ ...node, face }));

/**
 * `\mathbb` and its like. A letter without its own character stays the letter, and a number in a script stays a number: the 1 in
 * "\mathbb{R^{n+1}}" is not the 𝟙 of "\mathbb{1}".
 */
export const withLetters = (items: Formula, letters: ReadonlyMap<string, string>) =>
  restyle(items, (node, raised) => {
    const own = raised && /^\d/.test(node.text) ? undefined : letters.get(node.text);
    if (own) return { ...node, text: own, face: "upright" };
    return raised ? node : { ...node, face: "upright" };
  });

function restyle(items: Formula, change: Change, raised = false): Formula {
  const inside = (part: Formula) => restyle(part, change, raised);
  const script = (part: Formula | null) => part && restyle(part, change, true);
  return items.map((node): FormulaNode => {
    switch (node.kind) {
      case "symbol":
        return change(node, raised);
      case "words":
      case "space":
        return node;
      case "group":
      case "gap":
        return { ...node, items: inside(node.items) };
      case "fraction":
        return { ...node, top: inside(node.top), bottom: inside(node.bottom) };
      case "root":
        return { ...node, body: inside(node.body), index: script(node.index) };
      case "script":
        return { ...node, base: inside(node.base), above: script(node.above), below: script(node.below) };
      case "accent":
      case "fence":
        return { ...node, body: inside(node.body) };
      case "table":
        return { ...node, rows: node.rows.map((row) => row.map(inside)) };
    }
  });
}
