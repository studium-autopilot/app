/**
 * For `expo-symbols.test.mjs`: the SF Symbol names a set of sources passes, each with the file it is written in, read with
 * TypeScript's parser where the code passes them. `symbolNames.test.mjs` pins each way it reads one.
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import ts from "typescript";

const symbolsBuild = path.dirname(createRequire(import.meta.url).resolve("expo-symbols"));
/** Every SF Symbol name: the union `SFSymbol` is (sf-symbols-typescript, expo-symbols' own dependency). */
export const SF_NAMES = new Set(
  [
    ...readFileSync(
      path.join(path.dirname(createRequire(`${symbolsBuild}/`).resolve("sf-symbols-typescript")), "index.d.ts"),
      "utf8",
    ).matchAll(/^\s*\| '([^']+)'$/gm),
  ].map((m) => m[1]),
);

/** Props a library types as a symbol (`SymbolView`'s `name`, expo-ui `Image`'s `systemName`); the app's own are read from its types. */
const LIBRARY_PROPS = ["name", "systemName"];

const propName = (name) => (name && (ts.isIdentifier(name) || ts.isStringLiteral(name)) ? name.text : undefined);
const isWrapper = (node) =>
  ts.isJsxExpression(node) ||
  ts.isParenthesizedExpression(node) ||
  ts.isAsExpression(node) ||
  ts.isSatisfiesExpression(node) ||
  ts.isNonNullExpression(node);
const isFallback = (node) =>
  ts.isBinaryExpression(node) &&
  [ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.BarBarToken].includes(node.operatorToken.kind);
const isExported = (node) => (ts.getCombinedModifierFlags(node) & ts.ModifierFlags.Export) !== 0;

export const parse = (file, text) => ({
  file,
  ast: ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX),
});

/**
 * A symbol slot is a prop of a symbol's type (`name=`, `systemName=`, `icon=`, `symbol={{ name }}`; the app's own props found in
 * its types) in JSX, an object or a default, an argument for a function's symbol parameter, a constant, table, cast or
 * `satisfies` of a symbol's type, and what a function typed to return one returns. A symbol's type is `SFSymbol`, under any name
 * an import or alias gives it, or a symbol prop looked up by its name (`SymbolViewProps["name"]`, `IconProps["name"]`). What a
 * slot holds is read through branches, fallbacks, tables, names the file declares or imports from another source and the helpers
 * it calls (`fileSymbol(…)`: what they return and the literal types they declare). A literal that is no SF name is something else.
 */
export function symbolNames(sources) {
  const files = sources.map((source) => ({ ...source, locals: new Map(), aliases: new Map(), imports: new Map() }));
  /** Names of a symbol's type, and per object type its props of one. */
  const symbolTypes = new Set(["SFSymbol"]);
  const holders = new Map([["SymbolViewProps", new Set(["name"])]]);
  const isSymbolType = (type) =>
    type !== undefined &&
    !ts.isTypeLiteralNode(type) &&
    ((ts.isTypeReferenceNode(type) && symbolTypes.has(type.typeName.getText())) ||
      (ts.isIndexedAccessTypeNode(type) &&
        ts.isTypeReferenceNode(type.objectType) &&
        ts.isLiteralTypeNode(type.indexType) &&
        ts.isStringLiteral(type.indexType.literal) &&
        (holders.get(type.objectType.typeName.getText())?.has(type.indexType.literal.text) ?? false)) ||
      (ts.forEachChild(type, (child) => isSymbolType(child) || undefined) ?? false));

  // The types first, until an alias of an alias is known too: `import { SFSymbol as Sym }`, `type Glyph = Sym`, `interface P { lead: Glyph }`.
  const known = () => symbolTypes.size + [...holders.values()].reduce((count, names) => count + names.size, 0);
  for (let before = -1; before !== known();) {
    before = known();
    const visit = (node) => {
      if (ts.isImportSpecifier(node) && (node.propertyName ?? node.name).text === "SFSymbol")
        symbolTypes.add(node.name.text);
      if (ts.isTypeAliasDeclaration(node) && isSymbolType(node.type)) symbolTypes.add(node.name.text);
      const members = ts.isInterfaceDeclaration(node)
        ? node.members
        : ts.isTypeAliasDeclaration(node) && ts.isTypeLiteralNode(node.type)
          ? node.type.members
          : [];
      for (const member of members) {
        if (ts.isPropertySignature(member) && isSymbolType(member.type))
          holders.set(node.name.text, (holders.get(node.name.text) ?? new Set()).add(propName(member.name)));
      }
      ts.forEachChild(node, visit);
    };
    files.forEach((file) => visit(file.ast));
  }

  const props = new Set(LIBRARY_PROPS);
  const params = new Map();
  const helpers = new Map();
  const exported = new Map();
  const addHelper = (name, fn, file) => helpers.set(name, [...(helpers.get(name) ?? []), { fn, file }]);
  for (const file of files) {
    const visit = (node) => {
      if ((ts.isPropertySignature(node) || ts.isPropertyDeclaration(node)) && isSymbolType(node.type))
        props.add(propName(node.name));
      if (ts.isParameter(node) && isSymbolType(node.type)) {
        const fn = node.parent;
        const name = propName(fn.name) ?? (ts.isVariableDeclaration(fn.parent) ? propName(fn.parent.name) : undefined);
        if (ts.isIdentifier(node.name)) props.add(node.name.text);
        if (name) params.set(name, [...(params.get(name) ?? []), fn.parameters.indexOf(node)]);
      }
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
        file.locals.set(node.name.text, [...(file.locals.get(node.name.text) ?? []), node.initializer]);
        if (isExported(node))
          exported.set(node.name.text, [
            ...(exported.get(node.name.text) ?? []),
            { initializer: node.initializer, file },
          ]);
        if (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer))
          addHelper(node.name.text, node.initializer, file);
      }
      if (ts.isImportSpecifier(node) && !node.isTypeOnly)
        file.imports.set(node.name.text, (node.propertyName ?? node.name).text);
      if (ts.isFunctionDeclaration(node) && node.name) addHelper(node.name.text, node, file);
      if (ts.isTypeAliasDeclaration(node)) file.aliases.set(node.name.text, node.type);
      ts.forEachChild(node, visit);
    };
    visit(file.ast);
  }

  const helperNames = new Map();
  /** What the helpers of a name the sources declare can give back: the literal types of their return type, and what their returns hold. */
  const returnsOf = (name) => {
    if (!helperNames.has(name)) {
      helperNames.set(name, []);
      helperNames.set(
        name,
        (helpers.get(name) ?? []).flatMap(({ fn, file }) => [...spelled(fn.type, file), ...returned(fn, file)]),
      );
    }
    return helperNames.get(name);
  };
  /** The string literals (as nodes, so a name keeps the file it is written in) a type spells, through the file's own aliases and `ReturnType<typeof helper>`. */
  const spelled = (type, file, seen = new Set()) => {
    if (type === undefined) return [];
    if (ts.isLiteralTypeNode(type) && ts.isStringLiteral(type.literal)) return [type.literal];
    if (ts.isUnionTypeNode(type)) return type.types.flatMap((member) => spelled(member, file, seen));
    if (ts.isParenthesizedTypeNode(type)) return spelled(type.type, file, seen);
    if (!ts.isTypeReferenceNode(type)) return [];
    const [query] = type.typeArguments ?? [];
    if (type.typeName.getText() === "ReturnType" && query && ts.isTypeQueryNode(query))
      return returnsOf(query.exprName.getText());
    const alias = type.typeName.getText();
    if (!file.aliases.has(alias) || seen.has(alias)) return [];
    return spelled(file.aliases.get(alias), file, seen.add(alias));
  };
  /**
   * The string literals an expression can hold: its branches and fallbacks, a table's values, a list's items, a name's value (the
   * file's own, or what another source exports under the name it is imported by), a helper's result.
   */
  const results = (node, file, seen = new Set()) => {
    const of = (child) => results(child, file, seen);
    if (node === undefined) return [];
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return [node];
    if (isWrapper(node) || ts.isElementAccessExpression(node)) return of(node.expression);
    if (ts.isConditionalExpression(node)) return [...of(node.whenTrue), ...of(node.whenFalse)];
    if (isFallback(node)) return [...of(node.left), ...of(node.right)];
    if (ts.isArrayLiteralExpression(node)) return node.elements.flatMap(of);
    if (ts.isObjectLiteralExpression(node)) {
      return node.properties.flatMap((p) =>
        ts.isPropertyAssignment(p) ? of(p.initializer) : ts.isShorthandPropertyAssignment(p) ? of(p.name) : [],
      );
    }
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) return returnsOf(node.expression.text);
    if (!ts.isIdentifier(node) || seen.has(`${file.file}:${node.text}`)) return [];
    seen.add(`${file.file}:${node.text}`);
    if (file.locals.has(node.text)) return file.locals.get(node.text).flatMap(of);
    const imported = file.imports.get(node.text);
    return (exported.get(imported) ?? []).flatMap((source) => results(source.initializer, source.file, seen));
  };
  /** What a function's own returns hold (not a function's inside it). */
  const returned = (fn, file) => {
    if (fn.body === undefined) return [];
    if (!ts.isBlock(fn.body)) return results(fn.body, file);
    const found = [];
    const visit = (node) => {
      if (ts.isReturnStatement(node)) found.push(...results(node.expression, file));
      else if (!ts.isFunctionLike(node)) ts.forEachChild(node, visit);
    };
    visit(fn.body);
    return found;
  };

  const found = new Map();
  for (const file of files) {
    const add = (literals) =>
      literals.forEach(
        (literal) =>
          SF_NAMES.has(literal.text) &&
          !found.has(literal.text) &&
          found.set(literal.text, literal.getSourceFile().fileName),
      );
    const from = (node) => add(results(node, file));
    const visit = (node) => {
      if ((ts.isJsxAttribute(node) || ts.isPropertyAssignment(node)) && props.has(propName(node.name)))
        from(node.initializer);
      if (ts.isShorthandPropertyAssignment(node) && props.has(node.name.text)) from(node.name);
      if ((ts.isBindingElement(node) || ts.isParameter(node)) && props.has(propName(node.propertyName ?? node.name)))
        from(node.initializer);
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && params.has(node.expression.text)) {
        params.get(node.expression.text).forEach((index) => from(node.arguments[index]));
      }
      if ((ts.isVariableDeclaration(node) || ts.isPropertyDeclaration(node)) && isSymbolType(node.type))
        from(node.initializer);
      if ((ts.isAsExpression(node) || ts.isSatisfiesExpression(node)) && isSymbolType(node.type)) from(node.expression);
      if (ts.isFunctionLike(node) && isSymbolType(node.type)) add(returned(node, file));
      ts.forEachChild(node, visit);
    };
    visit(file.ast);
  }
  return found;
}
