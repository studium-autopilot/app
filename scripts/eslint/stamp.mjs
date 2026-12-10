/**
 * `stamp-in-transaction`: a synced write takes its stamp inside the transaction that writes it (`writeRows`,
 * apps/mobile/src/services/rowWrite.ts; docs/sync.md › Merge). The database runs transactions one after another, so a sync's merge
 * commits before such a write or after it; a stamp taken before the write's transaction began is older than what a merge may
 * commit in between, and the write then replaced a newer row with an older stamp: the devices kept different values (review of
 * 25.11.: an own course renamed on an iPad whose clock was ahead, marked passed on the phone while the phone's sync merged it).
 *
 * The stamps take the synced write's transaction (`SyncedTx`), so typecheck keeps them out of a plain one already. This rule
 * covers what types can't: a `SyncedTx` kept and used after the function it was given to, and an acknowledgment's stamp, which
 * takes none (`acknowledgment()`, only in the document store, by a disable comment there).
 *
 * Rejected: a call of `next()`, `provisional()`, `took()` (a learning event's time) or `acknowledgment()` on a stamper
 * (`stamper.next(tx)`, `rt.stamper.next(tx)`) anywhere but inside a function passed to a call of `writeRows(…)`, `writeEvent(…)`
 * or `syncedWrite(…)`; a plain `transaction(…)` doesn't count (sixth review of 25.11.). And the stamper under any name but its
 * own, which would hide those calls from this rule (seventh review of 25.11.): `const s = rt.stamper`, `{ stamper: s }`,
 * `s = rt.stamper`, `{ s: rt.stamper }`, a stamp taken off it uncalled (`const next = rt.stamper.next`), or a binding typed
 * `Stamper` or `Runtime["stamper"]` under another name. Review only: the stamper passed to a function whose parameter has
 * another name and a type that doesn't name it.
 *
 * Only the function a stamp is taken in counts: a stamp in a callback inside the write's function (`setTimeout(() =>
 * rt.stamper.next(tx))`, `rows.map(function () { … })`) may run after the transaction ended. A member reached by a constant
 * string (`stamper["next"]`, `rt["stamper"]`) is the same member.
 */

const STAMPS = new Set(["next", "provisional", "took", "acknowledgment"]);
const OPENERS = new Set(["writeRows", "writeEvent", "syncedWrite"]);

const nameOf = (node) => (node?.type === "Identifier" ? node.name : null);
/** A member's name: `a.b` and `a["b"]` (or a template without expressions) both give "b"; a computed one otherwise null. */
const memberName = (member) => {
  if (!member.computed) return nameOf(member.property);
  const key = member.property;
  if (key.type === "Literal" && typeof key.value === "string") return key.value;
  if (key.type === "TemplateLiteral" && key.expressions.length === 0) return key.quasis[0].value.cooked;
  return null;
};
const isStamper = (node) => nameOf(node) === "stamper" || (node.type === "MemberExpression" && memberName(node) === "stamper");
const opens = (call) => OPENERS.has(call.callee.type === "MemberExpression" ? memberName(call.callee) : nameOf(call.callee));
const isFunction = (node) => node.type === "ArrowFunctionExpression" || node.type === "FunctionExpression";
const anyFunction = (node) => isFunction(node) || node.type === "FunctionDeclaration";
const isOwnName = (node) => nameOf(node?.type === "AssignmentPattern" ? node.left : node) === "stamper";
/** A type that names the stamper: `Stamper`, `Runtime["stamper"]`, either in a union (`Stamper | undefined`). */
const typesStamper = (type) =>
  (type?.type === "TSTypeReference" && nameOf(type.typeName) === "Stamper") ||
  (type?.type === "TSIndexedAccessType" && type.indexType.type === "TSLiteralType" && type.indexType.literal.value === "stamper") ||
  (type?.type === "TSUnionType" && type.types.some(typesStamper));

export const stampInTransaction = {
  meta: {
    type: "problem",
    docs: { description: "A synced write takes its stamp inside its transaction (apps/mobile/src/services/rowWrite.ts)." },
    schema: [],
    messages: {
      outside:
        "A synced write takes its stamp inside the transaction that writes it, after any merge queued before it: writeRows(rt, (tx, at) => …) or writeEvent(rt, body, (tx, stamped) => …) (apps/mobile/src/services/rowWrite.ts), reading what it builds on from the stored rows there.",
      alias:
        "The stamper goes by its own name only (stamper, rt.stamper), its stamps called on it: under another name studium/stamp-in-transaction can't see where a stamp is taken.",
    },
  },
  create(context) {
    const alias = (node) => context.report({ node, messageId: "alias" });
    return {
      VariableDeclarator(node) {
        if (node.init && isStamper(node.init) && !isOwnName(node.id)) alias(node);
      },
      AssignmentExpression(node) {
        if (isStamper(node.right) && !isStamper(node.left)) alias(node);
      },
      Property(node) {
        // `{ stamper: s } = rt` renames it; `{ s: rt.stamper }` carries it under another name.
        const key = node.computed ? (node.key.type === "Literal" ? node.key.value : null) : nameOf(node.key);
        if (node.parent.type === "ObjectPattern" && key === "stamper" && !isOwnName(node.value)) alias(node);
        if (node.parent.type === "ObjectExpression" && isStamper(node.value) && key !== "stamper") alias(node);
      },
      MemberExpression(node) {
        // A stamp taken off the stamper uncalled (`rt.stamper.next`, passed or kept) runs where nothing checks it.
        if (!STAMPS.has(memberName(node)) || !isStamper(node.object)) return;
        if (!(node.parent.type === "CallExpression" && node.parent.callee === node)) alias(node);
      },
      Identifier(node) {
        if (node.name !== "stamper" && typesStamper(node.typeAnnotation?.typeAnnotation)) alias(node);
      },
      CallExpression(node) {
        const callee = node.callee;
        if (callee.type !== "MemberExpression" || !STAMPS.has(memberName(callee)) || !isStamper(callee.object)) return;
        let at = node.parent;
        while (at && !anyFunction(at)) at = at.parent;
        if (at && isFunction(at) && at.parent?.type === "CallExpression" && at.parent.arguments.includes(at) && opens(at.parent)) return;
        context.report({ node, messageId: "outside" });
      },
    };
  },
};
