/**
 * Enforces docs/design.md › Colours: all colours come from `useTheme()` and `ui/tokens` rather than hard-coded hex or
 * rgb()/rgba()/hsl()/hsla() literals. Exempt palette and colour-arithmetic files in eslint.config.mjs.
 */
const STANDALONE_HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const EMBEDDED_HEX = /(?:^|[\s,(])#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})(?=$|[\s,);])/;
const FUNC_COLOR = /\b(?:rgba?|hsla?)\s*\(/i;

function isRawColor(value) {
  return STANDALONE_HEX.test(value) || EMBEDDED_HEX.test(value) || FUNC_COLOR.test(value);
}

export default {
  meta: {
    type: "problem",
    docs: { description: "Disallow hard-coded hex and rgb/hsl colour literals outside theme tokens." },
    schema: [],
  },
  create(context) {
    return {
      Literal(node) {
        if (typeof node.value !== "string" || !isRawColor(node.value)) return;
        context.report({
          node,
          message: `Hard-coded colour '${node.value}' bypasses the theme. Take colours from useTheme() or ui/tokens.`,
        });
      },
      TemplateElement(node) {
        const text = node.value.cooked ?? node.value.raw ?? "";
        if (!isRawColor(text)) return;
        context.report({
          node,
          message:
            "Hard-coded colour literal in template string bypasses the theme. Take colours from useTheme() or ui/tokens.",
        });
      },
    };
  },
};
