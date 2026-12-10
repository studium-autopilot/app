/**
 * `synced-tx`: only apps/mobile/src/services/rowWrite.ts makes the transaction a synced write takes (`SyncedTx`,
 * apps/mobile/src/data/syncedTx.ts). Every write of synced rows and every stamp takes one, so typecheck keeps them out of a plain
 * transaction, which neither stamps in order nor asks for a sync; a cast elsewhere would let them back in (sixth review of 25.11.:
 * `rt.db.transaction(async (tx) => { rt.stamper.next(); …; putModuleState(tx, …) })` passed both lint rules of that day).
 *
 * Rejected: a type assertion to `SyncedTx` (`x as SyncedTx`, `<SyncedTx>x`, also under another name it was imported as) in any
 * file the config gives the rule, which leaves out rowWrite.ts and the tests. Also inside a union, an intersection or parentheses
 * (`x as SyncedTx | undefined`), and a type guard that declares a value one (`(tx): tx is SyncedTx => true`), which casts as
 * well.
 */

const nameOf = (node) => (node?.type === "Identifier" ? node.name : node?.type === "TSQualifiedName" ? nameOf(node.right) : null);

export const syncedTx = {
  meta: {
    type: "problem",
    docs: { description: "Only apps/mobile/src/services/rowWrite.ts makes a SyncedTx." },
    schema: [],
    messages: {
      made:
        "Only apps/mobile/src/services/rowWrite.ts makes a SyncedTx: write synced rows and events through writeRows(rt, (tx, at) => …), writeEvent or syncedWrite, which stamp inside the transaction and ask for a sync.",
    },
  },
  create(context) {
    const names = new Set(["SyncedTx"]);
    /** Whether a type is, or holds in a union, intersection or parentheses, `SyncedTx` under one of its names. */
    const namesSynced = (type) => {
      if (!type) return false;
      if (type.type === "TSTypeReference") return names.has(nameOf(type.typeName));
      if (type.type === "TSUnionType" || type.type === "TSIntersectionType") return type.types.some(namesSynced);
      if (type.type === "TSParenthesizedType" || type.type === "TSOptionalType") return namesSynced(type.typeAnnotation);
      return false;
    };
    const check = (node) => {
      if (namesSynced(node.typeAnnotation)) context.report({ node, messageId: "made" });
    };
    return {
      ImportSpecifier(node) {
        if (nameOf(node.imported) === "SyncedTx") names.add(node.local.name);
      },
      TSAsExpression: check,
      TSTypeAssertion: check,
      TSTypePredicate(node) {
        if (namesSynced(node.typeAnnotation?.typeAnnotation)) context.report({ node, messageId: "made" });
      },
    };
  },
};
