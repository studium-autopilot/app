/**
 * Enforces docs/design.md › Symbols: every `<Icon size={...}>` uses an `ICON.*` role size from `ui/tokens/iconSize.ts`
 * rather than an arbitrary numeric literal, so identical roles draw at the same size across screens.
 */
function hasRawNumber(node) {
  if (!node) return false;
  if (node.type === "TSAsExpression" || node.type === "TSSatisfiesExpression") return hasRawNumber(node.expression);
  if (node.type === "Literal" && typeof node.value === "number") return true;
  if (node.type === "ConditionalExpression") return hasRawNumber(node.consequent) || hasRawNumber(node.alternate);
  if (node.type === "LogicalExpression") return hasRawNumber(node.left) || hasRawNumber(node.right);
  if (node.type === "BinaryExpression") return hasRawNumber(node.left) || hasRawNumber(node.right);
  return false;
}

export default {
  meta: {
    type: "problem",
    docs: { description: "Require ICON.* role tokens for <Icon size={...}>." },
    schema: [],
  },
  create(context) {
    return {
      JSXOpeningElement(node) {
        if (node.name.type !== "JSXIdentifier" || node.name.name !== "Icon") return;
        for (const attr of node.attributes) {
          if (attr.type !== "JSXAttribute" || attr.name.type !== "JSXIdentifier" || attr.name.name !== "size") continue;
          if (!attr.value || attr.value.type !== "JSXExpressionContainer") continue;
          if (hasRawNumber(attr.value.expression)) {
            context.report({
              node: attr.value,
              message: "Use an ICON.* role token from ui/tokens instead of a raw numeric Icon size.",
            });
          }
        }
      },
    };
  },
};
