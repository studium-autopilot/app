import { describe, expect, it } from "vitest";
import type { Db } from "./db";
import { migrate } from "./migrations";
import { profileRow, provisionalHeld, settleOlderFirstStart, writeProfileFields } from "./profileRow";
import { openNodeDb } from "./testing/nodeDb";
import { syncedTx } from "./testing/syncedTx";

const T = Date.UTC(2026, 10, 16, 13, 0);

async function database(): Promise<Db> {
  const db = openNodeDb();
  await migrate(db);
  return db;
}

/** The profile row as a bundle without field stamps wrote it: the whole row, at a stamp, counting from `from` (null: the stamp). */
const whole = (db: Db, value: Record<string, unknown>, at: number, by: string, from: number | null = null) =>
  db.run(
    "INSERT OR REPLACE INTO user_row (kind, key, value, deleted, updated_at, updated_by, origin, effective_at) VALUES ('profile', 'profile', ?, 0, ?, ?, 'student', ?)",
    [JSON.stringify(value), at, by, from],
  );

describe("a first start begun on an older bundle, at each launch (settleOlderFirstStart)", () => {
  it("takes this device's unfinished whole row back to stamp 1, counting from it, so the answers given since win", async () => {
    const db = await database();
    // As a bundle that wrote `effective_at` left it: counting from its stamp.
    await whole(db, { firstName: "Alex", onboarded: false }, T, "dMe", T);
    await settleOlderFirstStart(db, "dMe");
    const row = await profileRow(db);
    expect([row?.t, row?.effectiveAt]).toEqual([1, undefined]);
  });

  it("leaves a finished profile, one in the field form, another device's and a deleted one as they are", async () => {
    const cases: [string, (db: Db) => Promise<unknown>][] = [
      // Every student who finished the first start before sync: their profile must keep its stamp at every launch.
      ["finished", (db) => whole(db, { firstName: "Alex", onboarded: true }, T, "dMe")],
      ["field form", (db) => writeProfileFields(syncedTx(db), { firstName: "Alex" }, { at: T, by: "dMe" })],
      ["another device's", (db) => whole(db, { firstName: "Alex", onboarded: false }, T, "dPad")],
      ["deleted", (db) => db.run("INSERT INTO user_row (kind, key, value, deleted, updated_at, updated_by) VALUES ('profile', 'profile', '{}', 1, ?, 'dMe')", [T])],
    ];
    for (const [name, write] of cases) {
      const db = await database();
      await write(db);
      const before = await profileRow(db);
      await settleOlderFirstStart(db, "dMe");
      expect(await profileRow(db), name).toEqual(before);
      await db.close();
    }
  });
});

describe("this device's provisional stamp held in the profile (provisionalHeld)", () => {
  it("counts only this device's, so a first start's next answer comes after its own and stays below an earlier first start elsewhere", async () => {
    const db = await database();
    await writeProfileFields(syncedTx(db), { firstName: "Kim" }, { at: 500, by: "dPad" });
    expect(provisionalHeld(await profileRow(db), "dMe")).toBe(0);
    await writeProfileFields(syncedTx(db), { targetGrade: 2 }, { at: 300, by: "dMe" });
    expect(provisionalHeld(await profileRow(db), "dMe")).toBe(300);
  });
});
