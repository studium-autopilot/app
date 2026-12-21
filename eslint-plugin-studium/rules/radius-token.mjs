/**
 * Enforces AGENTS.md rule 13 (docs/design.md › Corners): every corner radius comes from `RADIUS`, `SYSTEM_RADIUS`,
 * `concentric()`, `enclosing()`, or `appIconRadius()` in `ui/tokens/radius.ts`. Only `0` (flush edges) may be written raw.
 */
const RADIUS_PROPS = new Set([
  "borderRadius",
  "borderTopLeftRadius",
  "borderTopRightRadius",
  "borderBottomLeftRadius",
  "borderBottomRightRadius",
  "borderStartStartRadius",
  "borderStartEndRadius",
  "borderEndStartRadius",
  "borderEndEndRadius",
]);

function keyName(key, computed) {
  if (computed) return null;
  if (key.type === "Identifier") return key.name;
  if (key.type === "Literal" && typeof key.value === "string") return key.value;
  return null;
}

function isNonZeroNumber(node) {
  if (!node) return false;
  if (node.type === "Literal" && typeof node.value === "number") return node.value !== 0;
  if (node.type === "UnaryExpression" && (node.operator === "-" || node.operator === "+"))
    return isNonZeroNumber(node.argument);
  return false;
}

function numericLabel(node) {
  if (node.type === "Literal") return String(node.value);
  if (node.type === "UnaryExpression") return `${node.operator}${numericLabel(node.argument)}`;
  return "";
}

function checkValue(context, node, prop) {
  if (!node) return;
  if (node.type === "TSAsExpression" || node.type === "TSSatisfiesExpression") {
    checkValue(context, node.expression, prop);
    return;
  }
  if (node.type === "ConditionalExpression") {
    checkValue(context, node.consequent, prop);
    checkValue(context, node.alternate, prop);
    return;
  }
  if (node.type === "LogicalExpression") {
    checkValue(context, node.right, prop);
    return;
  }
  if (isNonZeroNumber(node)) {
    context.report({
      node,
      message: `Use RADIUS, SYSTEM_RADIUS, concentric(), enclosing(), or appIconRadius() instead of raw '${prop}: ${numericLabel(node)}'.`,
    });
  }
}

export default {
  meta: {
    type: "problem",
    docs: { description: "Require radius tokens instead of raw corner radius numbers." },
    schema: [],
  },
  create(context) {
    return {
      Property(node) {
        const prop = keyName(node.key, node.computed);
        if (!prop || !RADIUS_PROPS.has(prop)) return;
        checkValue(context, node.value, prop);
      },
    };
  },
};
