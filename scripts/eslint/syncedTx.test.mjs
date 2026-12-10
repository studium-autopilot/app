import { beforeAll, describe, expect, it } from "vitest";
import { eslint, LOAD_TIMEOUT_MS, loadProject } from "./testing.mjs";

beforeAll(loadProject, LOAD_TIMEOUT_MS);
const rule = "studium/synced-tx";

/** The rule's findings for `code` as the text of an app file (`file` must be one the project knows). */
async function findings(code, file = "apps/mobile/src/services/studyActions.ts") {
  const [result] = await eslint.lintText(code, { filePath: file });
  const fatal = result.messages.find((m) => m.fatal);
  if (fatal) throw new Error(fatal.message);
  return result.messages.filter((m) => m.ruleId === rule).map((m) => m.line);
}

const HEAD = [
  'import type { Runtime } from "./runtime";',
  'import type { SyncedTx } from "../data/syncedTx";',
  "declare function put(db: SyncedTx, at: unknown): Promise<void>;",
  "",
].join("\n");

describe("studium/synced-tx", () => {
  // A cast inside a union or parentheses, or through a type guard, passed: the rule read only a bare type reference.
  it("fails on the cast inside a union, an intersection or parentheses, and on a type guard that declares one", async () => {
    const codes = [
      `${HEAD}export const a = (rt: Runtime) => put(rt.db as SyncedTx | undefined as SyncedTx, 1);\n`,
      `${HEAD}export const b = (rt: Runtime) => put(rt.db as unknown as (SyncedTx & object), 1);\n`,
      `${HEAD}export const c = (tx: unknown): tx is SyncedTx => tx !== null;\n`,
      `${HEAD}export const d = (rt: Runtime) => put(rt.db as unknown as (SyncedTx), 1);\n`,
    ];
    const results = [];
    for (const code of codes) results.push((await findings(code)).length > 0);
    expect(results).toEqual([true, true, true, true]);
  });

  it("covers the screens in app/ as well as src/", async () => {
    const code = 'import type { SyncedTx } from "../src/data/syncedTx";\nexport const a = (x: unknown) => x as SyncedTx;\n';
    expect(await findings(code, "apps/mobile/app/aktualisierungen.tsx")).toEqual([2]);
  });

  it("fails on the review's probe made to typecheck: a plain transaction cast to write synced rows", async () => {
    const code = `${HEAD}export const a = (rt: Runtime) => rt.db.transaction(async (tx) => put(tx as SyncedTx, 1));\n`;
    expect(await findings(code)).toEqual([4]);
  });

  it("fails on every form of the cast: through unknown, angle brackets, a qualified name and another local name", async () => {
    const codes = [
      `${HEAD}export const a = (rt: Runtime) => put(rt.db as unknown as SyncedTx, 1);\n`,
      `${HEAD}export const b = (rt: Runtime) => put(<SyncedTx>rt.db, 1);\n`,
      `import type * as Synced from "../data/syncedTx";\nimport type { Runtime } from "./runtime";\nexport const c = (rt: Runtime) => rt.db as Synced.SyncedTx;\n`,
      `import type { SyncedTx as Tx } from "../data/syncedTx";\nimport type { Runtime } from "./runtime";\nexport const d = (rt: Runtime) => rt.db as Tx;\n`,
    ];
    const results = [];
    for (const code of codes) results.push(await findings(code));
    expect(results).toEqual([[4], [4], [3], [3]]);
  });

  it("passes rowWrite.ts, which makes them, a test, and the type used without a cast", async () => {
    const cast = `${HEAD}export const a = (rt: Runtime) => rt.db.transaction(async (tx) => put(tx as SyncedTx, 1));\n`;
    expect(await findings(cast, "apps/mobile/src/services/rowWrite.ts")).toEqual([]);
    expect(await findings(cast, "apps/mobile/src/services/studyActions.test.ts")).toEqual([]);
    const typed = `${HEAD}export const b = (tx: SyncedTx) => put(tx, 1);\nexport const c = (db: unknown) => db as Runtime;\n`;
    expect(await findings(typed)).toEqual([]);
  });
});
