import { describe, expect, it } from "vitest";
import { resetDeviceValues } from "./deviceRepo";
import { dataTables, migrate, MIGRATIONS, NewerDatabaseError, type Migration } from "./migrations";
import { lastStamp } from "./stamp";
import { openNodeDb } from "./testing/nodeDb";

describe("serialDb", () => {
  it("commits a transaction, rolls back on throw, and serializes concurrent reads", async () => {
    const db = openNodeDb();
    await db.exec("CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT)");
    await db.transaction(async (tx) => {
      await tx.run("INSERT INTO t (id, v) VALUES (?, ?)", [1, "a"]);
    });
    await expect(
      db.transaction(async (tx) => {
        await tx.run("INSERT INTO t (id, v) VALUES (?, ?)", [2, "b"]);
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
    expect(await db.all("SELECT id, v FROM t")).toEqual([{ id: 1, v: "a" }]);

    const order: string[] = [];
    const tx = db.transaction(async (inner) => {
      order.push("tx start");
      await inner.run("INSERT INTO t (id, v) VALUES (3, 'c')");
      await new Promise((resolve) => setTimeout(resolve, 10));
      order.push("tx end");
    });
    const outside = db.get<{ c: number }>("SELECT COUNT(*) AS c FROM t").then((row) => order.push(`read ${row?.c}`));
    await Promise.all([tx, outside]);
    expect(order).toEqual(["tx start", "tx end", "read 2"]);
  });
});

describe("migrate", () => {
  it("creates schema once, opens additive newer DBs, and refuses breaking newer DBs even after reset", async () => {
    const db = openNodeDb();
    expect(await migrate(db)).toBe(MIGRATIONS.length);
    expect(await migrate(db)).toBe(MIGRATIONS.length);
    const added: Migration = { sql: "CREATE TABLE later (x INTEGER);" };
    expect(await migrate(db, [...MIGRATIONS, added])).toBe(MIGRATIONS.length + 1);
    expect(await migrate(db)).toBe(MIGRATIONS.length + 1);

    const db2 = openNodeDb();
    const breaking: Migration = { sql: "CREATE TABLE replacement (x INTEGER);", breaksOlder: true };
    await migrate(db2, [...MIGRATIONS, breaking]);
    await resetDeviceValues(db2, "device-2");
    await expect(migrate(db2)).rejects.toBeInstanceOf(NewerDatabaseError);
  });

  it("leaves the previous version intact when a migration fails", async () => {
    const db = openNodeDb();
    const failing: Migration[] = [
      { sql: "CREATE TABLE a (x INTEGER);" },
      { sql: "CREATE TABLE b (x INTEGER); SELECT * FROM missing;" },
    ];
    await expect(migrate(db, failing)).rejects.toThrow();
    expect(await db.get("PRAGMA user_version")).toEqual({ user_version: 1 });
    expect(await db.get("SELECT name FROM sqlite_master WHERE name = 'b'")).toBeNull();
  });
});

describe("tables and clock", () => {
  it("lists every table except device_value for a wipe and caps remote clock skew", async () => {
    const db = openNodeDb();
    await migrate(db);
    const tables = await dataTables(db);
    expect(tables).not.toContain("device_value");
    const now = 1_000_000_000_000;
    await db.exec(
      `INSERT INTO user_row (kind, key, value, updated_at, updated_by) VALUES ('todo', 'b', '{}', ${now + 86_400_000}, 'dother')`,
    );
    expect(await lastStamp(db, "dme", now)).toBe(now + 600_000);
  });
});
