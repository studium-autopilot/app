/**
 * `radius-token`: a corner radius in the app is a token (`RADIUS.<role>`, `SYSTEM_RADIUS.<container>`) or comes from the rule for
 * nested shapes (`concentric`, `enclosing`), all in `apps/mobile/src/ui/radius.ts`, the only file with radius numbers. Radii typed
 * by hand nested a rounded shape in another without following its curve: the ≡ menu's selected row was rounded at 8 inside a
 * popover rounded at about 30 and looked pinched at the corner (Philip, 18.11.).
 *
 * Where a radius is written: a property, JSX attribute or assignment target named `borderRadius` (and its per-corner forms),
 * `cornerRadius` or `radius`; the arguments of expo-ui's `cornerRadius(…)`, `clipShape(…)`, `mask(…)` and `buttonBorderShape(…)`.
 * Rejected there: any number but 0, also in arithmetic on a token (`RADIUS.card + 4`) or in a call (`Math.min(4, …)`). A name is
 * followed to what it stands for in the same file: a constant's value (`const R = 7`) and, for a parameter of a function of the
 * file, the argument of every call (`rounded(7)` where `rounded = (r) => ({ borderRadius: r })`).
 * Allowed: a share of a size, a size without numbers or tokens divided by a number above 1 or multiplied by a fraction below 1
 * (`size / 2`, `side * 0.3`). Not followed: names imported from other files, destructured parameters, object members, the names
 * in a share's size and in the arguments of other calls (`Math.max(width, …)`); a helper's inset or gap is searched for numbers only.
 */

const RADIUS_NAME = /^(?:border\w*Radius|cornerRadius|radius)$/u;
const TOKEN = /^(?:RADIUS|SYSTEM_RADIUS)$/u;
/** expo-ui modifiers whose numbers are corner radii (`clipShape("roundedRectangle", 12)`). */
const RADIUS_CALLS = new Set(["cornerRadius", "clipShape", "mask", "buttonBorderShape"]);
/** The rule's helpers: of these arguments only the radii are followed; an inset or gap is spacing, but never a typed number. */
const HELPER_RADII = { concentric: new Set([0, 2]), enclosing: new Set([0]) };

const nameOf = (key) => (key?.type === "Identifier" || key?.type === "JSXIdentifier" ? key.name : key?.type === "Literal" ? String(key.value) : null);
const calleeName = (call) => nameOf(call.callee.type === "MemberExpression" ? call.callee.property : call.callee);

/** The child nodes of a node, without the parent link. */
function children(node) {
  return Object.entries(node)
    .filter(([key]) => key !== "parent")
    .flatMap(([, value]) => (Array.isArray(value) ? value : [value]))
    .filter((value) => value && typeof value.type === "string");
}

function some(node, test) {
  return test(node) || children(node).some((child) => some(child, test));
}

const isNumber = (node) => node.type === "Literal" && typeof node.value === "number";
const isToken = (node) => node.type === "Identifier" && TOKEN.test(node.name);

/** `size / 2`, `side * 0.3`: the operand that is a size when `node` is a share of one, else null. */
function shareOf(node) {
  if (node.type !== "BinaryExpression") return null;
  const [size, factor] = isNumber(node.right) ? [node.left, node.right.value] : isNumber(node.left) && node.operator === "*" ? [node.right, node.left.value] : [null, 0];
  if (!size || some(size, (n) => isNumber(n) || isToken(n))) return null;
  return (node.operator === "/" && factor > 1) || (node.operator === "*" && factor > 0 && factor < 1) ? size : null;
}

function findVariable(scope, name) {
  for (let s = scope; s; s = s.upper) {
    const found = s.set.get(name);
    if (found) return found;
  }
  return null;
}

/** The variable a function is called by: its declaration's name, or the constant it is assigned to. */
const nameNodeOf = (fn) => (fn.type === "FunctionDeclaration" ? fn.id : fn.parent?.type === "VariableDeclarator" ? fn.parent.id : null);

export const radiusToken = {
  meta: {
    type: "problem",
    docs: { description: "Corner radii come from apps/mobile/src/ui/radius.ts (docs/design.md › Corners)." },
    schema: [],
    messages: {
      literal:
        "A corner radius is a token: RADIUS.<role> or SYSTEM_RADIUS.<container>, or concentric(outer, inset) / enclosing(inner, gap) for a shape inside or around another (apps/mobile/src/ui/radius.ts). Circles and pills are RADIUS.pill; a share of a size (size / 2) is fine.",
    },
  },
  create(context) {
    const { sourceCode } = context;
    const reported = new WeakSet();
    const report = (node) => {
      if (reported.has(node)) return;
      reported.add(node);
      context.report({ node, messageId: "literal" });
    };

    /** A name in a radius: the constant's value, or each call's argument for a parameter of a function of this file. */
    function follow(identifier, seen) {
      const variable = findVariable(sourceCode.getScope(identifier), identifier.name);
      const def = variable?.defs[0];
      if (!def || seen.has(def.name)) return;
      seen.add(def.name);
      if (def.type === "Variable" && def.node.id === def.name && def.node.init) return check(def.node.init, seen);
      if (def.type !== "Parameter") return;
      const index = def.node.params.findIndex((p) => p === def.name || (p.type === "AssignmentPattern" && p.left === def.name));
      const named = nameNodeOf(def.node);
      if (index < 0 || !named) return;
      const fn = findVariable(sourceCode.getScope(named), named.name);
      for (const ref of fn?.references ?? []) {
        const call = ref.identifier.parent;
        if (call?.type === "CallExpression" && call.callee === ref.identifier && call.arguments[index]) check(call.arguments[index], seen);
      }
      if (def.node.params[index]?.type === "AssignmentPattern") check(def.node.params[index].right, seen);
    }

    /**
     * Every typed number in a radius expression; with `deep`, also what its names stand for. The arguments of another call are
     * only searched for numbers: what a name passed to `Math.max` stands for need not be a radius.
     */
    function check(node, seen = new Set(), deep = true) {
      if (!node) return;
      if (isNumber(node)) return node.value === 0 ? undefined : report(node);
      if (node.type === "Identifier") return deep && !isToken(node) ? follow(node, seen) : undefined;
      // `[12, 16][i]` or `SIZES[i]`: the table looked up holds the numbers as much as the key does.
      if (node.type === "MemberExpression") return node.computed ? [node.object, node.property].forEach((part) => check(part, seen, deep)) : undefined;
      if (/Function/u.test(node.type)) return undefined;
      if (node.type === "ConditionalExpression") return [node.consequent, node.alternate].forEach((branch) => check(branch, seen, deep));
      // A share's size may hold names for sizes (`DOT / 2`), not followed; only typed numbers in it count.
      const share = shareOf(node);
      if (share) return check(share, seen, false);
      if (node.type === "CallExpression") {
        const radii = HELPER_RADII[calleeName(node)];
        node.arguments.forEach((arg, i) => check(arg, seen, Boolean(radii?.has(i)) && deep));
        return;
      }
      for (const child of children(node)) check(child, seen, deep);
    }

    return {
      Property(node) {
        if (RADIUS_NAME.test(nameOf(node.key) ?? "")) check(node.value);
      },
      JSXAttribute(node) {
        if (!RADIUS_NAME.test(nameOf(node.name) ?? "")) return;
        check(node.value?.type === "JSXExpressionContainer" ? node.value.expression : node.value);
      },
      AssignmentExpression(node) {
        if (node.left.type === "MemberExpression" && RADIUS_NAME.test(nameOf(node.left.property) ?? "")) check(node.right);
      },
      CallExpression(node) {
        if (RADIUS_CALLS.has(calleeName(node) ?? "")) node.arguments.forEach((arg) => check(arg));
      },
    };
  },
};
