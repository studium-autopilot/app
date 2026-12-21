// Custom AST guardrails loaded by `oxlint.config.mjs` via `jsPlugins` (AGENTS.md › Rules and what enforces them).
// Kept outside Rust built-ins only because these checks match project-specific AST shapes:
// - `sa/protected-redirect-to`: every expo-router `<*.Protected>` group must declare a non-empty `redirectTo`.
// - `sa/no-date`: packages use `core/time` (`IsoDate`, injected `Clock`), never `Date`.
// - `sa/no-locale`: packages never call `toLocale*` or `localeCompare` (Node vs Hermes divergence).
export default {
  meta: { name: "sa" },
  rules: {
    "protected-redirect-to": {
      create(context) {
        return {
          JSXOpeningElement(node) {
            if (node.name?.type !== "JSXMemberExpression" || node.name.property?.name !== "Protected") return;
            const attr = node.attributes.find((a) => a.type === "JSXAttribute" && a.name?.name === "redirectTo");
            const missing =
              !attr ||
              !attr.value ||
              (attr.value.type === "Literal" && attr.value.value === "") ||
              (attr.value.type === "JSXExpressionContainer" &&
                ((attr.value.expression.type === "Identifier" && attr.value.expression.name === "undefined") ||
                  (attr.value.expression.type === "Literal" &&
                    (attr.value.expression.value === null || attr.value.expression.value === ""))));
            if (missing) {
              context.report({
                node: attr ?? node,
                message:
                  "Give every Protected group a redirectTo; without one expo-router falls back to the first unguarded route.",
              });
            }
          },
        };
      },
    },
    "no-date": {
      create(context) {
        return {
          NewExpression(node) {
            if (node.callee?.type === "Identifier" && node.callee.name === "Date") {
              context.report({ node, message: "Dates go through core/time (IsoDate, Berlin wall time)." });
            }
          },
          CallExpression(node) {
            if (node.callee?.type === "Identifier" && node.callee.name === "Date") {
              context.report({ node, message: "Dates go through core/time (IsoDate, Berlin wall time)." });
            }
          },
          MemberExpression(node) {
            if (
              node.object?.type === "Identifier" &&
              node.object.name === "Date" &&
              (node.property?.name === "now" || node.property?.name === "parse")
            ) {
              context.report({ node, message: "Use the injected Clock and core/time." });
            }
            if (
              node.object?.type === "Identifier" &&
              /^(globalThis|global|window|self)$/.test(node.object.name) &&
              node.property?.name === "Date"
            ) {
              context.report({
                node,
                message: "Dates go through core/time and the injected Clock, also when reached through the global object.",
              });
            }
          },
        };
      },
    },
    "no-locale": {
      create(context) {
        return {
          MemberExpression(node) {
            if (node.property?.type !== "Identifier") return;
            if (/^toLocale/.test(node.property.name)) {
              context.report({
                node,
                message: "Locale formatting differs between Node and Hermes; the app writes the text.",
              });
            } else if (node.property.name === "localeCompare") {
              context.report({ node, message: "Collation follows the device; use core/sources/order." });
            }
          },
        };
      },
    },
  },
};
