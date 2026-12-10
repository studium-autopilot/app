/**
 * The app's own lint rules: each one closes a class of mistake that was fixed by hand more than once (AGENTS.md › Rules and what
 * enforces them).
 *
 * `counted-noun`: a number followed by a noun goes through `count` in `apps/mobile/src/ui/format.ts`. Hand-built plurals said
 * "1 Termine" (dd7d6954), "1 Karten neu" and "noch 1 Tage". Needs type information: the number is any expression whose type is a
 * number.
 * `meta-line`: parts joined by " · " go through `joinParts` (or `partRuns`) in the same file, which leave out missing parts. Hand-built
 * joins left "Üben · " with nothing after it (dd63778e) and said "unbenotet · unbenotet" (d0da82d3).
 * `radius-token`: corner radii from `apps/mobile/src/ui/radius.ts` only (`radius.mjs`).
 * `system-dialogs`: iOS's action sheet and text prompt only through `apps/mobile/src/ui/actionSheet.ts` and `ui/prompt.ts`
 * (`dialogs.mjs`).
 */
import ts from "typescript";
import { maxLinesDirective } from "./directives.mjs";
import { systemDialogs } from "./dialogs.mjs";
import { radiusToken } from "./radius.mjs";
import { stampInTransaction } from "./stamp.mjs";
import { writeFromStored } from "./stored.mjs";
import { syncedTx } from "./syncedTx.mjs";

/** Words after a number that read the same for one and for more: units and abbreviations. */
const INVARIANT = new Set(["ECTS", "KB", "MB", "GB", "Min.", "Std.", "Mon.", "J.", "S.", "FS", "Sem.", "Uhr"]);
/** Nouns whose plural is the singular ("1 Kapitel", "3 Kapitel"), also at the end of a compound ("Unterkapitel"). */
const SAME_IN_PLURAL = /(?:kapitel|semester|zeichen|treffer|stapel)$/i;

/** A number's following text: blanks, maybe one adjective ("neue", "offenen"), then a capitalised word, the noun. */
const NOUN_AFTER = /^[ \u00a0]+(?:\p{Ll}+(?:e|en|er|es|em)[ \u00a0]+)?(\p{Lu}[\p{L}\p{M}]*\.?)/u;
const DOT = "·";
/** A text that starts or ends with the separator: half of a join, glued on elsewhere ("Üben · "). */
const EDGE_DOT = /^[\s\u00a0\u2060]*·|·[\s\u00a0\u2060]*$/;

function numericCheck(context) {
  const services = context.sourceCode.parserServices;
  if (!services?.program || !services.esTreeNodeToTSNodeMap) {
    throw new Error(`studium/counted-noun needs type information (parserOptions.projectService) for ${context.filename}`);
  }
  const checker = services.program.getTypeChecker();
  return (node) => {
    if (node.type === "Literal") return typeof node.value === "number";
    const type = checker.getTypeAtLocation(services.esTreeNodeToTSNodeMap.get(node));
    const parts = (type.isUnion() ? type.types : [type]).filter((t) => !(t.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Null)));
    return parts.length > 0 && parts.every((t) => t.flags & ts.TypeFlags.NumberLike);
  };
}

function nounAfter(text) {
  const word = NOUN_AFTER.exec(text)?.[1];
  return word && !INVARIANT.has(word) && !SAME_IN_PLURAL.test(word) ? word : null;
}

const isOne = (node) => node.type === "Literal" && (node.value === 1 || node.value === "1");

/** The words of a text branch, lower case and without umlauts ("Einträge" → "eintrage"); null for anything else. */
function wordsOf(node) {
  const text = node.type === "Literal" && typeof node.value === "string" ? node.value : node.type === "TemplateLiteral" ? node.quasis.map((q) => q.value.cooked ?? "").join(" ") : null;
  if (text === null) return null;
  return (text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").match(/\p{L}+/gu) ?? []).filter((word) => word.length > 2);
}

/** One branch has a word the other has with a plural ending: "tag"/"tage", "eintrag"/"eintrage", "datei"/"dateien". */
function singularAndPlural(a, b) {
  const pair = (one, many) => many.length > one.length && many.startsWith(one) && /^(?:e|n|en|er|s|nen|r)$/.test(many.slice(one.length));
  return a.some((x) => b.some((y) => pair(x, y) || pair(y, x)));
}

/** `n === 1 ? "1 Termin" : `${n} Termine``, `n > 1 ? "neue Termine" : "neuer Termin"`: a plural picked by hand. */
function picksPlural(node) {
  const test = node.test;
  if (test.type !== "BinaryExpression") return false;
  const one = ["===", "!==", "==", "!="].includes(test.operator) && (isOne(test.left) || isOne(test.right));
  const bound = test.right.type === "Literal" ? test.right.value : test.left.type === "Literal" ? test.left.value : null;
  const more = [">", "<=", ">=", "<"].includes(test.operator) && (bound === 1 || bound === 2);
  if (!one && !more) return false;
  const a = wordsOf(node.consequent);
  const b = wordsOf(node.alternate);
  return Boolean(a && b && singularAndPlural(a, b));
}

const countedNoun = {
  meta: {
    type: "problem",
    docs: { description: "A number followed by a noun goes through count() so one reads in the singular." },
    schema: [],
    messages: {
      noun: 'A number followed by "{{word}}" builds a plural by hand ("1 Termine"): use count(n, one, many) from apps/mobile/src/ui/format.ts.',
      pick: "A plural picked by comparing with 1: use count(n, one, many), or plural(n, one, many) for the word alone, from apps/mobile/src/ui/format.ts.",
    },
  },
  create(context) {
    const isNumber = numericCheck(context);
    return {
      TemplateLiteral(node) {
        node.expressions.forEach((expression, i) => {
          const word = nounAfter(node.quasis[i + 1]?.value.cooked ?? "");
          if (word && isNumber(expression)) context.report({ node: expression, messageId: "noun", data: { word } });
        });
      },
      BinaryExpression(node) {
        if (node.operator !== "+" || node.right.type !== "Literal" || typeof node.right.value !== "string") return;
        const word = nounAfter(node.right.value);
        if (word && isNumber(node.left)) context.report({ node: node.left, messageId: "noun", data: { word } });
      },
      JSXExpressionContainer(node) {
        const siblings = node.parent.children;
        const next = siblings?.[siblings.indexOf(node) + 1];
        if (next?.type !== "JSXText" || node.expression.type === "JSXEmptyExpression") return;
        const word = nounAfter(next.value);
        if (word && isNumber(node.expression)) context.report({ node: node.expression, messageId: "noun", data: { word } });
      },
      ConditionalExpression(node) {
        if (picksPlural(node)) context.report({ node, messageId: "pick" });
      },
    };
  },
};

const metaLineRule = {
  meta: {
    type: "problem",
    docs: { description: 'Parts joined by " · " go through joinParts(), which leaves out missing parts.' },
    schema: [],
    messages: {
      join: "Parts joined by \" · \" by hand leave a dangling \"·\" when a part is missing: use joinParts(...parts), or partRuns([...parts]) for runs of their own style, from apps/mobile/src/ui/format.ts.",
    },
  },
  create(context) {
    const reported = new Set();
    const report = (node) => {
      if (reported.has(node)) return;
      reported.add(node);
      context.report({ node, messageId: "join" });
    };
    const hasDot = (node) => node.type === "Literal" && typeof node.value === "string" && node.value.includes(DOT);
    return {
      CallExpression(node) {
        const callee = node.callee;
        if (callee.type === "MemberExpression" && callee.property.type === "Identifier" && callee.property.name === "join" && node.arguments[0] && hasDot(node.arguments[0])) {
          report(node.arguments[0]);
        }
      },
      TemplateLiteral(node) {
        if (node.expressions.length > 0 && node.quasis.some((quasi) => quasi.value.cooked?.includes(DOT))) report(node);
      },
      BinaryExpression(node) {
        if (node.operator !== "+") return;
        if (hasDot(node.left)) report(node.left);
        if (hasDot(node.right)) report(node.right);
      },
      Literal(node) {
        if (typeof node.value === "string" && EDGE_DOT.test(node.value) && node.parent.type !== "ImportDeclaration") report(node);
      },
      JSXText(node) {
        if (!node.value.includes(DOT)) return;
        const siblings = node.parent.children;
        const i = siblings.indexOf(node);
        if (siblings[i - 1]?.type === "JSXExpressionContainer" || siblings[i + 1]?.type === "JSXExpressionContainer") report(node);
      },
    };
  },
};

/**
 * `no-disable-max-lines`: AGENTS.md rule 1 has no exception, so no directive comment may switch `max-lines` off
 * (`directives.mjs`). Line comments are checked too, although ESLint ignores some of them. A config comment that switches this
 * rule off in its own file is beyond any ESLint rule: `scripts/lint-bypass.mjs` finds it before the lint runs.
 */
const noDisableMaxLines = {
  meta: {
    type: "problem",
    docs: { description: "No directive comment switches off max-lines (AGENTS.md rule 1: no file is exempt)." },
    schema: [],
    messages: {
      named: "A comment must not switch off max-lines (AGENTS.md rule 1 has no exception): split the file by concept.",
      bare: "A disable comment without a rule list also switches off max-lines (AGENTS.md rule 1 has no exception): name the rule it is for.",
    },
  },
  create(context) {
    return {
      // A disable comment hides every problem from its own start on (a disable-line one, the whole line), so a comment that
      // disables this rule would hide its own finding. The finding therefore sits at column 0 of the comment's line, one before
      // the first column ESLint reports (ESLint compares positions only), where no directive reaches; the tests pin it.
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          const messageId = maxLinesDirective(comment.value);
          if (messageId) context.report({ loc: { start: { line: comment.loc.start.line, column: -1 }, end: comment.loc.end }, messageId });
        }
      },
    };
  },
};

export default {
  meta: { name: "studium" },
  rules: {
    "counted-noun": countedNoun,
    "meta-line": metaLineRule,
    "no-disable-max-lines": noDisableMaxLines,
    "radius-token": radiusToken,
    "stamp-in-transaction": stampInTransaction,
    "synced-tx": syncedTx,
    "system-dialogs": systemDialogs,
    "write-from-stored": writeFromStored,
  },
};
