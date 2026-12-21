/**
 * Modeled after T3 Code's `shadcn/no-restyle`: components exported from `src/ui/` own their visual look.
 * Outside `src/ui/`, pick a variant/prop (or add one to the component); pass only layout styles at call sites.
 * On `Txt`, use `weight` instead of overriding `fontWeight` in `style`.
 */
const OWNED_COMPONENTS = new Set([
  "AreaHead",
  "Button",
  "Card",
  "ChoiceChips",
  "CompactRow",
  "CopyButton",
  "DateBlock",
  "DateRow",
  "DenseRow",
  "EmptyState",
  "Footnote",
  "LockCard",
  "MenuButton",
  "MenuRow",
  "NoticeLine",
  "PageHead",
  "Pill",
  "Row",
  "RowGroup",
  "Screen",
  "SearchField",
  "Segmented",
  "SettingRow",
  "Sheet",
  "SheetBar",
  "SheetScreen",
  "StepButton",
  "Swatch",
  "SwitchRow",
  "TextField",
  "Tile",
  "TileGrid",
  "TimeRow",
  "ToggleChips",
  "UnofficialMark",
]);

const LAYOUT_PROPS = new Set([
  "alignSelf",
  "aspectRatio",
  "bottom",
  "display",
  "end",
  "flex",
  "flexBasis",
  "flexGrow",
  "flexShrink",
  "height",
  "left",
  "margin",
  "marginBottom",
  "marginEnd",
  "marginHorizontal",
  "marginLeft",
  "marginRight",
  "marginStart",
  "marginTop",
  "marginVertical",
  "maxHeight",
  "maxWidth",
  "minHeight",
  "minWidth",
  "position",
  "right",
  "start",
  "top",
  "width",
  "zIndex",
]);

function isUiImport(source) {
  return /(?:^|\/)ui(?:\/(?:index|charts(?:\/index)?))?$/.test(source);
}

function propKeyName(prop) {
  if (prop.type !== "Property" || prop.computed) return null;
  if (prop.key.type === "Identifier") return prop.key.name;
  if (prop.key.type === "Literal" && typeof prop.key.value === "string") return prop.key.value;
  return null;
}

function collectStyleSheets(ast) {
  const sheets = new Map();
  const objectVars = new Map();
  for (const stmt of ast.body) {
    if (stmt.type !== "VariableDeclaration") continue;
    for (const decl of stmt.declarations) {
      if (decl.id.type !== "Identifier" || !decl.init) continue;
      const init =
        decl.init.type === "TSAsExpression" || decl.init.type === "TSSatisfiesExpression"
          ? decl.init.expression
          : decl.init;
      if (init.type === "ObjectExpression") {
        objectVars.set(decl.id.name, init);
        continue;
      }
      if (
        init.type === "CallExpression" &&
        init.callee.type === "MemberExpression" &&
        init.callee.object.type === "Identifier" &&
        init.callee.object.name === "StyleSheet" &&
        init.callee.property.type === "Identifier" &&
        init.callee.property.name === "create" &&
        init.arguments[0]?.type === "ObjectExpression"
      ) {
        const entries = new Map();
        for (const prop of init.arguments[0].properties) {
          const name = propKeyName(prop);
          if (name && prop.value.type === "ObjectExpression") entries.set(name, prop.value);
        }
        sheets.set(decl.id.name, entries);
      }
    }
  }
  return { sheets, objectVars };
}

function collectStyleObjects(expr, sheets, objectVars, seen = new Set()) {
  if (!expr) return [];
  if (expr.type === "TSAsExpression" || expr.type === "TSSatisfiesExpression") {
    return collectStyleObjects(expr.expression, sheets, objectVars, seen);
  }
  if (expr.type === "ObjectExpression") return [expr];
  if (expr.type === "ArrayExpression")
    return expr.elements.flatMap((el) => collectStyleObjects(el, sheets, objectVars, seen));
  if (expr.type === "ConditionalExpression") {
    return [
      ...collectStyleObjects(expr.consequent, sheets, objectVars, seen),
      ...collectStyleObjects(expr.alternate, sheets, objectVars, seen),
    ];
  }
  if (expr.type === "LogicalExpression") return collectStyleObjects(expr.right, sheets, objectVars, seen);
  if (expr.type === "Identifier" && objectVars.has(expr.name) && !seen.has(expr.name)) {
    seen.add(expr.name);
    return [objectVars.get(expr.name)];
  }
  if (
    expr.type === "MemberExpression" &&
    !expr.computed &&
    expr.object.type === "Identifier" &&
    expr.property.type === "Identifier" &&
    sheets.has(expr.object.name)
  ) {
    const obj = sheets.get(expr.object.name).get(expr.property.name);
    return obj ? [obj] : [];
  }
  return [];
}

export default {
  meta: {
    type: "problem",
    docs: { description: "Prevent restyling owned src/ui/ components from screens; allow layout styles only." },
    schema: [],
  },
  create(context) {
    const importedOwned = new Map();
    const importedTxt = new Set();
    const { sheets, objectVars } = collectStyleSheets(context.sourceCode.ast);

    return {
      ImportDeclaration(node) {
        if (typeof node.source.value !== "string" || !isUiImport(node.source.value)) return;
        for (const spec of node.specifiers) {
          if (spec.type !== "ImportSpecifier") continue;
          const orig = spec.imported.type === "Identifier" ? spec.imported.name : spec.imported.value;
          const local = spec.local.name;
          if (OWNED_COMPONENTS.has(orig)) importedOwned.set(local, orig);
          if (orig === "Txt") importedTxt.add(local);
        }
      },
      JSXOpeningElement(node) {
        if (node.name.type !== "JSXIdentifier") return;
        const local = node.name.name;
        const owned = importedOwned.get(local);
        const isTxt = importedTxt.has(local);
        if (!owned && !isTxt) return;

        for (const attr of node.attributes) {
          if (attr.type !== "JSXAttribute" || attr.name.type !== "JSXIdentifier" || attr.name.name !== "style")
            continue;
          if (!attr.value || attr.value.type !== "JSXExpressionContainer") continue;
          const objects = collectStyleObjects(attr.value.expression, sheets, objectVars);
          for (const obj of objects) {
            for (const prop of obj.properties) {
              const name = propKeyName(prop);
              if (!name) continue;
              if (isTxt && name === "fontWeight") {
                context.report({
                  node: attr,
                  message:
                    'Use Txt\'s `weight` prop ("regular" | "medium" | "semibold") instead of overriding \'fontWeight\' in style.',
                });
              } else if (owned && !LAYOUT_PROPS.has(name)) {
                context.report({
                  node: attr,
                  message: `<${owned}> owns its look; pick a variant or prop (or add one in src/ui/) instead of overriding '${name}'. Only layout styles belong at call sites.`,
                });
              }
            }
          }
        }
      },
    };
  },
};
