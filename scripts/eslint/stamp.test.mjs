import { beforeAll, describe, expect, it } from "vitest";
import { eslint, LOAD_TIMEOUT_MS, loadProject } from "./testing.mjs";

beforeAll(loadProject, LOAD_TIMEOUT_MS);
const rule = "studium/stamp-in-transaction";

/** The rule's findings for `code` as the text of an app file (`file` must be one the project knows). */
async function findings(code, file = "apps/mobile/src/services/rowWrite.ts") {
  const [result] = await eslint.lintText(code, { filePath: file });
  const fatal = result.messages.find((m) => m.fatal);
  if (fatal) throw new Error(fatal.message);
  return result.messages.filter((m) => m.ruleId === rule).map((m) => m.line);
}

const HEAD = 'import type { Runtime } from "./runtime";\nimport { writeRows } from "./rowWrite";\ndeclare function put(db: unknown, at: unknown): Promise<void>;\n';

describe("studium/stamp-in-transaction", () => {
  // The walk went past the callback a stamp sat in up to the write's function, and a string key hid the member.
  it("fails on a stamp in a callback inside the write's function, and on members reached by a string", async () => {
    const later = `${HEAD}export const a = (rt: Runtime) => writeRows(rt, async (tx) => {\n  setTimeout(() => put(tx, rt.stamper.next(tx)), 10);\n});\n`;
    const declared = `${HEAD}export const b = (rt: Runtime) => writeRows(rt, async (tx) => {\n  function later() { return rt.stamper.next(tx); }\n  return put(tx, later);\n});\n`;
    const computed = `${HEAD}export const c = (rt: Runtime) => rt.stamper["next"](tx);\n`;
    const keyed = `${HEAD}export const d = (rt: Runtime) => rt["stamper"].next(tx);\n`;
    const inside = `${HEAD}export const e = (rt: Runtime) => writeRows(rt, async (tx) => put(tx, rt.stamper["next"](tx)));\n`;
    expect([await findings(later), await findings(declared), await findings(computed), await findings(keyed), await findings(inside)]).toEqual([
      [5],
      [5],
      [4],
      [4],
      [],
    ]);
  });

  it("covers the screens in app/ as well as src/", async () => {
    const code = 'import type { Runtime } from "../src/services/runtime";\nexport const a = (rt: Runtime) => rt.stamper.next(tx);\n';
    expect(await findings(code, "apps/mobile/app/aktualisierungen.tsx")).toEqual([2]);
  });

  it("fails on the past mistake: a stamp taken before the write's transaction began (saveOwnCourse, 25.11.)", async () => {
    const code = `${HEAD}export async function save(rt: Runtime) {\n  await put(rt.db, rt.stamper.next());\n}\n`;
    expect(await findings(code)).toEqual([5]);
  });

  it("fails on a stamp taken before a transaction it is passed into, and on a provisional one, also through a bare stamper", async () => {
    const before = `${HEAD}export async function a(rt: Runtime) {\n  const at = rt.stamper.next(tx);\n  await rt.db.transaction(async (tx) => put(tx, at));\n}\n`;
    const provisional = `${HEAD}export const b = (rt: Runtime) => rt.stamper.provisional(tx, 0);\n`;
    const bare = `${HEAD}export const c = (stamper: Runtime["stamper"]) => stamper.next(tx);\n`;
    expect([await findings(before), await findings(provisional), await findings(bare)]).toEqual([[5], [4], [4]]);
  });

  it("fails on a stamp inside a plain transaction (the sixth review's probe), and on an acknowledgment's stamp outside the document store", async () => {
    const plain = `${HEAD}export const a = (rt: Runtime) => rt.db.transaction(async (tx) => {\n  await put(tx, rt.stamper.next(tx));\n});\n`;
    const kept = `${HEAD}export async function b(rt: Runtime) {\n  let kept: unknown;\n  await writeRows(rt, async (tx) => { kept = tx; });\n  await put(kept, rt.stamper.next(kept));\n}\n`;
    const seen = `${HEAD}export const c = (rt: Runtime) => rt.stamper.acknowledgment();\n`;
    expect([await findings(plain), await findings(kept), await findings(seen)]).toEqual([[5], [7], [4]]);
  });

  it("fails on a learning event's time taken before its transaction (learningLog.ts before 25.11.)", async () => {
    const code = `${HEAD}export async function rate(rt: Runtime, t: number) {\n  rt.stamper.took(tx, t);\n  await rt.db.transaction(async (tx) => put(tx, t));\n}\n`;
    expect(await findings(code)).toEqual([5]);
  });

  it("fails on the stamper under another name, which would hide its stamps from the rule (seventh review of 25.11.)", async () => {
    const codes = [
      `${HEAD}export const a = (rt: Runtime) => { const s = rt.stamper; return s.next(tx); };\n`,
      `${HEAD}export const b = (rt: Runtime) => { const { stamper: s } = rt; return s.next(tx); };\n`,
      `${HEAD}export const c = (rt: Runtime) => { const { next } = rt.stamper; return next(tx); };\n`,
      `${HEAD}export const d = (rt: Runtime) => { const next = rt.stamper.next; return next(tx); };\n`,
      `${HEAD}export const e = (s: Runtime["stamper"]) => s.next(tx);\n`,
      `${HEAD}import type { Stamper } from "../data/stamp";\nexport const f = (s: Stamper | undefined) => s?.next(tx);\n`,
      `${HEAD}export const g = (rt: Runtime) => ({ s: rt.stamper });\n`,
      `${HEAD}let s: unknown;\nexport const h = (rt: Runtime) => { s = rt.stamper; };\n`,
    ];
    const results = [];
    for (const code of codes) results.push(await findings(code));
    expect(results).toEqual([[4], [4], [4], [4], [4], [5], [4], [5]]);
  });

  it("passes the stamper under its own name: destructured, passed on, held by the runtime", async () => {
    const ok = [
      `${HEAD}export const a = (rt: Runtime) => { const { stamper } = rt; return stamper.last(); };\n`,
      `${HEAD}import type { Stamper } from "../data/stamp";\ndeclare function open(db: unknown, stamper?: Stamper): void;\nexport const b = (rt: Runtime) => open(rt.db, rt.stamper);\n`,
      `${HEAD}import type { Stamper } from "../data/stamp";\nexport const c = (stamper: Stamper) => ({ stamper });\n`,
    ];
    for (const code of ok) expect(await findings(code), code).toEqual([]);
  });

  it("passes a stamp inside a function passed to writeRows(), writeEvent() or syncedWrite(), and the stamper's other calls", async () => {
    const ok = [
      `${HEAD}declare function syncedWrite(rt: Runtime, work: (tx: unknown) => Promise<void>): Promise<void>;\nexport const b = (rt: Runtime) => syncedWrite(rt, async (tx) => { await put(tx, rt.stamper.provisional(tx, 3)); });\n`,
      `${HEAD}export const c = (rt: Runtime) => writeRows(rt, async (tx) => put(tx, rt.stamper.next(tx)));\n`,
      `${HEAD}export const d = (rt: Runtime) => [rt.stamper.last(), rt.stamper.observe(1), rt.stamper.wrote()];\n`,
      `${HEAD}export const e = (items: Iterator<number>) => items.next();\n`,
      `${HEAD}declare function syncedWrite(rt: Runtime, work: (tx: unknown) => Promise<void>): Promise<void>;\nexport const f = (rt: Runtime) => syncedWrite(rt, async (tx) => { rt.stamper.took(tx, 1); await put(tx, 1); });\n`,
      `${HEAD}declare function writeEvent(rt: Runtime, body: unknown, work: (tx: unknown) => Promise<void>): Promise<void>;\nexport const g = (rt: Runtime) => writeEvent(rt, {}, async (tx) => put(tx, rt.stamper.next(tx)));\n`,
    ];
    for (const code of ok) expect(await findings(code), code).toEqual([]);
  });
});
