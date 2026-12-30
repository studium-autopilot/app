/** What a sign is by where it stands, and which signs carry their bounds above and below. */
import { BIG_OPERATORS, LIMIT_FUNCTIONS } from "./symbols";
import type { Formula, FormulaNode, SymbolRole } from "./types";

/** A binary sign with nothing to its left is a sign of its number: "−x", "= −1", "(−1)". */
export function settleRoles(items: Formula): Formula {
  let left: SymbolRole | null = null;
  return items.map((node) => {
    if (node.kind === "space") return node;
    const role = node.kind === "symbol" || node.kind === "group" ? (node.role ?? "ord") : "ord";
    const sign =
      role === "bin" &&
      (left === null || left === "bin" || left === "rel" || left === "open" || left === "punct" || left === "op");
    left = sign ? "ord" : role;
    return sign && node.kind === "symbol" ? { ...node, role: "ord" } : node;
  });
}

const LIMIT_SIGNS = new Set([...BIG_OPERATORS.values()].filter((o) => o.limits).map((o) => o.text));
const LIMIT_WORDS: ReadonlySet<string> = new Set([...LIMIT_FUNCTIONS].map(functionText));
export function takesLimits(node: FormulaNode | undefined): boolean {
  if (node?.kind === "symbol") return node.role === "op" && (LIMIT_SIGNS.has(node.text) || LIMIT_WORDS.has(node.text));
  return node?.kind === "group" && node.items.length === 1 && takesLimits(node.items[0]);
}

export function functionText(name: string): string {
  const joined: Readonly<Record<string, string>> = {
    limsup: "lim sup",
    liminf: "lim inf",
    argmax: "arg max",
    argmin: "arg min",
  };
  return joined[name] ?? name;
}
