import { describe, expect, it } from "vitest";
import { migrate } from "./migrations";
import { openNodeDb } from "./testing/nodeDb";
import { syncedTx } from "./testing/syncedTx";
import { deleteTodo, loadUserState, putTick, putTodo, storedTicks, weighed } from "./userRepo";

describe("user rows", () => {
  it("stamps a write with its device and keeps a deletion as a tombstone", async () => {
    const db = openNodeDb();
    await migrate(db);
    await putTodo(syncedTx(db), { id: "t1", text: "Folien drucken", done: false }, 0, { at: 100, by: "dpad" });
    expect((await loadUserState(db)).todos.map((t) => t.id)).toEqual(["t1"]);
    await deleteTodo(syncedTx(db), "t1", { at: 101, by: "dphone" });
    expect((await loadUserState(db)).todos).toEqual([]);
    expect(
      await db.get("SELECT deleted, updated_at, updated_by FROM user_row WHERE kind = 'todo' AND key = 't1'"),
    ).toEqual({
      deleted: 1,
      updated_at: 101,
      updated_by: "dphone",
    });
  });

  it("keeps who wrote a tick and when it counts from", async () => {
    const db = openNodeDb();
    await migrate(db);
    await putTick(
      syncedTx(db),
      { key: "S100:2", moduleCode: "S100", done: true },
      { at: 30, by: "d" },
      weighed({ origin: "assistant", at: 3 }),
    );
    expect((await storedTicks(db)).map((t) => [t.key, t.origin, t.effectiveAt])).toEqual([["S100:2", "assistant", 3]]);
  });

  it("leaves out a damaged row instead of failing the whole load", async () => {
    const db = openNodeDb();
    await migrate(db);
    await db.exec(`
      INSERT INTO user_row (kind, key, value, updated_at, updated_by) VALUES ('module', 'B110', '{"code":"B110","status":"passed"}', 1, 'd');
      INSERT INTO user_row (kind, key, value, updated_at, updated_by) VALUES ('module', 'B130', '{"code":', 2, 'd');
      INSERT INTO user_row (kind, key, value, updated_at, updated_by) VALUES ('module', 'X', '{"status":"open"}', 3, 'd');
    `);
    expect((await loadUserState(db)).modules).toEqual([{ code: "B110", status: "passed" }]);
  });
});
