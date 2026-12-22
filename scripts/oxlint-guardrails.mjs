// Custom AST guardrails loaded by `oxlint.config.mjs` via `jsPlugins` (AGENTS.md).
// Kept outside Rust built-ins only because these checks match project-specific AST shapes:
// - `sa/protected-redirect-to`: every expo-router `<*.Protected>` group must declare a non-empty `redirectTo`.
// - `sa/no-date`: packages use `core/time` (`IsoDate`, injected `Clock`), never `Date`.
// - `sa/no-locale`: packages never call `toLocale*` or `localeCompare` (Node vs Hermes divergence).
// - `sa/no-hand-plural`, `sa/no-hand-joined-parts`: the app's counted nouns and " · " lines go through ui/text.
// - `sa/no-date-string`: the app never lets `Date` parse a string (a bare `YYYY-MM-DD` parses as UTC midnight).
// - `sa/vocabulary`: the app's word list (scripts/oxlint-vocabulary.mjs).
// - `sa/screen-boundaries`, `sa/no-mensa-in-refresh`, `sa/plan-exam-only`, `sa/no-mail-to-assistant`: where the app's layers
//   may reach (scripts/oxlint-app-boundaries.mjs).
import {
  noMailToAssistantRule,
  noMensaInRefreshRule,
  planExamOnlyRule,
  screenBoundariesRule,
} from "./oxlint-app-boundaries.mjs";
import { vocabularyRule } from "./oxlint-vocabulary.mjs";
function staticPropName(node) {
  if (!node.computed) return node.property?.type === "Identifier" ? node.property.name : null;
  return node.property?.type === "Literal" && typeof node.property.value === "string" ? node.property.value : null;
}

const SEPARATOR = " · ";
const isText = (node) =>
  (node?.type === "Literal" && typeof node.value === "string") || node?.type === "TemplateLiteral";
const isOne = (node) => node?.type === "Literal" && node.value === 1;
const isStringy = (node) =>
  isText(node) ||
  (node?.type === "BinaryExpression" && node.operator === "+" && (isText(node.left) || isText(node.right)));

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
            const prop = staticPropName(node);
            if (!prop || node.object?.type !== "Identifier") return;
            if (node.object.name === "Date" && (prop === "now" || prop === "parse")) {
              context.report({ node, message: "Use the injected Clock and core/time." });
            }
            if (/^(globalThis|global|window|self)$/.test(node.object.name) && prop === "Date") {
              context.report({
                node,
                message:
                  "Dates go through core/time and the injected Clock, also when reached through the global object.",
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
            const prop = staticPropName(node);
            if (!prop) return;
            if (/^toLocale/.test(prop)) {
              context.report({
                node,
                message: "Locale formatting differs between Node and Hermes; the app writes the text.",
              });
            } else if (prop === "localeCompare") {
              context.report({ node, message: "Collation follows the device; use core/sources/order." });
            }
          },
        };
      },
    },
    "no-hand-plural": {
      create(context) {
        return {
          ConditionalExpression(node) {
            const test = node.test;
            if (test?.type !== "BinaryExpression" || !["===", "!==", "==", "!="].includes(test.operator)) return;
            if (!isOne(test.left) && !isOne(test.right)) return;
            const [one, many] = test.operator.startsWith("!")
              ? [node.alternate, node.consequent]
              : [node.consequent, node.alternate];
            const short = (n) => n?.type === "Literal" && typeof n.value === "string" && n.value.length <= 3;
            // `n === 1 ? "" : "e"` builds a suffix; `n === 1 ? "1 Termin" : `${n} Termine`` builds the whole count.
            const suffix = short(one) && short(many);
            const counted =
              one?.type === "Literal" &&
              typeof one.value === "string" &&
              /^(1|ein|eine|einen|einem|einer)\s/i.test(one.value) &&
              many?.type === "TemplateLiteral" &&
              many.quasis[0]?.value.raw === "" &&
              many.expressions.length > 0;
            if (!suffix && !counted) return;
            context.report({
              node,
              message: 'Counted nouns go through count()/plural() from ui/text; hand-built ones said "1 Termine".',
            });
          },
        };
      },
    },
    "no-hand-joined-parts": {
      create(context) {
        const report = (node) =>
          context.report({
            node,
            message:
              'Lines with " · " go through joinParts()/partRuns() from ui/text; hand-built ones left "Üben · " dangling.',
          });
        return {
          Literal(node) {
            if (typeof node.value !== "string") return;
            if (node.value === SEPARATOR || node.value.startsWith(SEPARATOR) || node.value.endsWith(SEPARATOR))
              report(node);
          },
          TemplateLiteral(node) {
            // A separator next to an interpolation joins parts by hand; one inside fixed text (`"Mo · Di"`) is wording.
            node.quasis.forEach((quasi, i) => {
              const text = quasi.value.cooked ?? quasi.value.raw;
              const afterExpr = i > 0 && text.startsWith(SEPARATOR);
              const beforeExpr = i < node.quasis.length - 1 && text.endsWith(SEPARATOR);
              if (afterExpr || beforeExpr) report(quasi);
            });
          },
        };
      },
    },
    vocabulary: vocabularyRule,
    "screen-boundaries": screenBoundariesRule,
    "no-mensa-in-refresh": noMensaInRefreshRule,
    "plan-exam-only": planExamOnlyRule,
    "no-mail-to-assistant": noMailToAssistantRule,
    "no-date-string": {
      create(context) {
        const message =
          'Don\'t let Date parse a string: "YYYY-MM-DD" is UTC midnight. Use parseIsoDate/toBerlin from core/time.';
        return {
          NewExpression(node) {
            if (node.callee?.type === "Identifier" && node.callee.name === "Date" && node.arguments.length === 1) {
              if (isStringy(node.arguments[0])) context.report({ node, message });
            }
          },
          MemberExpression(node) {
            if (node.object?.type === "Identifier" && node.object.name === "Date" && staticPropName(node) === "parse") {
              context.report({ node, message });
            }
          },
        };
      },
    },
  },
};
