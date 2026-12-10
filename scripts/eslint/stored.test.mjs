import { beforeAll, describe, expect, it } from "vitest";
import { eslint, LOAD_TIMEOUT_MS, loadProject } from "./testing.mjs";

beforeAll(loadProject, LOAD_TIMEOUT_MS);
const rule = "studium/write-from-stored";

/** The rule's findings for `code` as the text of an app file, as `line:column`. */
async function findings(code, file = "apps/mobile/src/services/rowWrite.ts") {
  const [result] = await eslint.lintText(code, { filePath: file });
  const fatal = result.messages.find((m) => m.fatal);
  if (fatal) throw new Error(fatal.message);
  return result.messages.filter((m) => m.ruleId === rule).map((m) => `${m.line}:${m.column}`);
}

const HEAD = [
  'import type { Runtime } from "./runtime";',
  'import { syncedWrite, writeEvent, writeRows } from "./rowWrite";',
  "declare function put(db: unknown, value: unknown, at?: unknown): Promise<void>;",
  "declare function stored(db: unknown): Promise<number[]>;",
  "",
].join("\n");

describe("studium/write-from-stored", () => {
  it("fails on the past mistakes: a module's other fields and a to-do's place read from memory inside the write (review of 25.11.)", async () => {
    const module = `${HEAD}export const a = (rt: Runtime) => writeRows(rt, async (tx, at) => put(tx, rt.user.modules, at));\n`;
    const todo = `${HEAD}export const b = (rt: Runtime) => writeRows(rt, async (tx, at) => {\n  await put(tx, rt.user.todos.length, at);\n});\n`;
    expect([await findings(module), await findings(todo)]).toEqual([["5:75"], ["6:17"]]);
  });

  it("fails on any use of the runtime in a learning event's or the profile's write, also passed on to a helper", async () => {
    const event = `${HEAD}export const a = (rt: Runtime) => writeEvent(rt, { kind: "bury", cardId: "k" }, async (tx) => put(tx, rt.learning.options));\n`;
    const helper = `${HEAD}declare function plan(rt: Runtime): number;\nexport const b = (rt: Runtime) => syncedWrite(rt, async (tx) => put(tx, plan(rt)));\n`;
    expect([await findings(event), await findings(helper)]).toEqual([["5:103"], ["6:78"]]);
  });

  it("fails on a write whose function it can't look into, or whose runtime has no name", async () => {
    const named = `${HEAD}declare function work(tx: unknown, at: unknown): Promise<void>;\nexport const a = (rt: Runtime) => writeRows(rt, work);\n`;
    const member = `${HEAD}export const b = (o: { rt: Runtime }) => writeRows(o.rt, async (tx, at) => put(tx, 1, at));\n`;
    expect([await findings(named), await findings(member)]).toEqual([["6:49"], ["5:52"]]);
  });

  it("passes stored rows and values read before the call", async () => {
    const ok = [
      `${HEAD}export const a = (rt: Runtime) => writeRows(rt, async (tx, at) => put(tx, await stored(tx), at));\n`,
      `${HEAD}export async function b(rt: Runtime) {\n  const { random } = rt.deps;\n  await writeRows(rt, async (tx, at) => put(tx, random(), at));\n  rt.changed();\n}\n`,
    ];
    for (const code of ok) expect(await findings(code), code).toEqual([]);
  });
});
