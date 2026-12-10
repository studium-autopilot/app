/**
 * `write-from-stored`: a synced write builds on the rows as stored in its transaction, never on the runtime's copies in memory
 * (`rt.user`, `rt.learning`), which a sync's merge replaces only after it committed: a write queued behind the merge read the
 * copy from before it and wrote back what the merge had replaced (apps/mobile/src/services/rowWrite.ts, docs/sync.md › Merge;
 * review of 25.11.: module states, to-dos, the plan's day, options and decks read that way).
 *
 * Rejected: any use of the runtime inside the function passed to `writeRows(rt, …)`, `writeEvent(rt, …)` or `syncedWrite(rt, …)`,
 * and a function passed there that isn't written in place, which the rule can't look into. What such a write needs besides the
 * stored rows (`rt.deps`, `rt.reference`, the stamper) is read before the call.
 */

const WRITERS = new Set(["writeRows", "writeEvent", "syncedWrite"]);

const nameOf = (node) => (node?.type === "Identifier" ? node.name : null);
const isFunction = (node) => node?.type === "ArrowFunctionExpression" || node?.type === "FunctionExpression";
const calleeName = (call) => nameOf(call.callee.type === "MemberExpression" && !call.callee.computed ? call.callee.property : call.callee);

function variableOf(scope, name) {
  for (let at = scope; at; at = at.upper) {
    const variable = at.set.get(name);
    if (variable) return variable;
  }
  return null;
}

const inside = (node, outer) => node.range[0] >= outer.range[0] && node.range[1] <= outer.range[1];

export const writeFromStored = {
  meta: {
    type: "problem",
    docs: { description: "A synced write builds on the stored rows of its transaction, not on the runtime's copies (apps/mobile/src/services/rowWrite.ts)." },
    schema: [],
    messages: {
      runtime:
        "A synced write builds on the rows as stored in its transaction (tx), not on the runtime's copies in memory, which a merge queued before it replaces only after it committed: read them from tx (loadUserState(tx), storedNotes(tx), …), and what isn't a synced row (rt.deps, rt.reference) before the call (apps/mobile/src/services/rowWrite.ts).",
      inPlace: "Write the function a synced write runs in place, so the rule can check that it builds on the stored rows only (apps/mobile/src/services/rowWrite.ts).",
      runtimeName: "Pass the runtime to a synced write by its name (rt), so the rule can check that the write doesn't read it (apps/mobile/src/services/rowWrite.ts).",
    },
  },
  create(context) {
    const source = context.sourceCode;
    return {
      CallExpression(node) {
        if (!WRITERS.has(calleeName(node)) || node.arguments.length < 2) return;
        const runtime = node.arguments[0];
        const work = node.arguments[node.arguments.length - 1];
        if (!isFunction(work)) return context.report({ node: work, messageId: "inPlace" });
        if (runtime.type !== "Identifier") return context.report({ node: runtime, messageId: "runtimeName" });
        const variable = variableOf(source.getScope(node), runtime.name);
        for (const reference of variable?.references ?? []) {
          if (inside(reference.identifier, work)) context.report({ node: reference.identifier, messageId: "runtime" });
        }
      },
    };
  },
};
