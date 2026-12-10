import { describe, expect, it } from "vitest";
import { DEFAULT_COLOUR_SET } from "../ui/palette";
import { DEVICE_DEFAULTS, loadDeviceValues, resetDeviceValues, saveDeviceValue, SYNC_DEFAULTS } from "./deviceRepo";
import { dataTables, migrate, MIGRATIONS, NewerDatabaseError, type Migration } from "./migrations";
import { lastStamp } from "./stamp";
import { openNodeDb } from "./testing/nodeDb";

describe("serialDb", () => {
  it("commits a transaction and rolls one back on a throw", async () => {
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
  });

  it("lets nothing else in while a transaction runs", async () => {
    const db = openNodeDb();
    await db.exec("CREATE TABLE t (n INTEGER)");
    const order: string[] = [];
    const tx = db.transaction(async (inner) => {
      order.push("tx start");
      await inner.run("INSERT INTO t (n) VALUES (1)");
      await new Promise((resolve) => setTimeout(resolve, 10));
      order.push("tx end");
    });
    const outside = db.get<{ c: number }>("SELECT COUNT(*) AS c FROM t").then((row) => order.push(`read ${row?.c}`));
    await Promise.all([tx, outside]);
    expect(order).toEqual(["tx start", "tx end", "read 1"]);
  });

  it("returns null for no row and counts changes", async () => {
    const db = openNodeDb();
    await db.exec("CREATE TABLE t (n INTEGER)");
    expect(await db.get("SELECT n FROM t")).toBeNull();
    expect(await db.run("INSERT INTO t (n) VALUES (1), (2)")).toBe(2);
  });
});

describe("migrate", () => {
  it("creates the schema once and records the version", async () => {
    const db = openNodeDb();
    expect(await migrate(db)).toBe(MIGRATIONS.length);
    expect(await migrate(db)).toBe(MIGRATIONS.length);
    expect(await db.get("PRAGMA user_version")).toEqual({ user_version: MIGRATIONS.length });
    const tables = (await db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'")).map((r) => r.name);
    expect(tables).toEqual(expect.arrayContaining(["user_row", "learning_event", "card_state", "doc_document", "document_state"]));
    expect(tables).not.toContain("event_state");
  });

  it("opens a newer database unchanged when the newer migrations only added", async () => {
    // An over-the-air update ran its migration, then the app rolled back to the bundle that knows only the first one.
    const db = openNodeDb();
    const added: Migration = { sql: "CREATE TABLE later (x INTEGER);" };
    expect(await migrate(db, [...MIGRATIONS, added])).toBe(MIGRATIONS.length + 1);
    expect(await migrate(db)).toBe(MIGRATIONS.length + 1);
  });

  it("refuses a newer database past a migration that broke older readers", async () => {
    const db = openNodeDb();
    const breaking: Migration = { sql: "CREATE TABLE replacement (x INTEGER);", breaksOlder: true };
    await migrate(db, [...MIGRATIONS, breaking, { sql: "CREATE TABLE later (x INTEGER);" }]);
    await expect(migrate(db, [...MIGRATIONS, breaking])).resolves.toBe(MIGRATIONS.length + 2);
    await expect(migrate(db)).rejects.toBeInstanceOf(NewerDatabaseError);
  });

  it("keeps the schema floor when the device values are reset", async () => {
    const db = openNodeDb();
    await migrate(db, [...MIGRATIONS, { sql: "CREATE TABLE replacement (x INTEGER);", breaksOlder: true }]);
    await resetDeviceValues(db, "device-2");
    await expect(migrate(db)).rejects.toBeInstanceOf(NewerDatabaseError);
  });

  it("keeps the appearance, which describes the device, when the device values are reset", async () => {
    const db = openNodeDb();
    await migrate(db);
    await saveDeviceValue(db, "appearance", "dark");
    await saveDeviceValue(db, "demo", true);
    await resetDeviceValues(db, "device-2");
    const values = await loadDeviceValues(db, () => "device-1");
    expect([values.appearance, values.demo]).toEqual(["dark", false]);
  });

  it.each([false, true])("keeps the sync switch (on: %s), the student's choice for the device, and drops the marks beside it", async (on) => {
    const db = openNodeDb();
    await migrate(db);
    await saveDeviceValue(db, "sync", { ...SYNC_DEFAULTS, on, account: "a1", read: { "dPad/state.json": "1:2" }, wroteState: "h" });
    await resetDeviceValues(db, "device-2");
    expect((await loadDeviceValues(db, () => "device-1")).sync).toEqual({ ...SYNC_DEFAULTS, on });
  });

  // Philip, 17.11.: the template's colours are the standard, the app's own a switch away.
  it("starts a device that never chose in the Obsidian set, the default the theme draws before the store has loaded", async () => {
    const db = openNodeDb();
    await migrate(db);
    expect((await loadDeviceValues(db, () => "device-1")).colourSet).toBe("obsidian");
    expect(DEVICE_DEFAULTS.colourSet).toBe(DEFAULT_COLOUR_SET);
  });

  // Only the switch stores the value: a stored "app" is a device that turned the Obsidian set on and off again while the app's
  // own colours were the default, a choice that stays.
  it.each(["app", "obsidian"] as const)("keeps a stored colour set (%s), a choice for the device as the appearance, also when the device values are reset", async (chosen) => {
    const db = openNodeDb();
    await migrate(db);
    await saveDeviceValue(db, "colourSet", chosen);
    expect((await loadDeviceValues(db, () => "device-1")).colourSet).toBe(chosen);
    await resetDeviceValues(db, "device-2");
    expect((await loadDeviceValues(db, () => "device-1")).colourSet).toBe(chosen);
  });

  it("loads a device that stored a dark palette when Warm and Grau were a choice, and drops the value on a reset", async () => {
    // Philip, 12.11.: "grau und warm weg". A stored "warm" is never read: there is one dark palette.
    const db = openNodeDb();
    await migrate(db);
    await db.run("INSERT INTO device_value (key, value) VALUES ('darkVariant', ?)", [JSON.stringify("warm")]);
    const values = await loadDeviceValues(db, () => "device-1");
    expect(values).not.toHaveProperty("darkVariant");
    await resetDeviceValues(db, "device-2");
    expect(await db.all("SELECT key FROM device_value WHERE key = 'darkVariant'")).toEqual([]);
  });

  it("leaves the previous version intact when a migration fails", async () => {
    const db = openNodeDb();
    const failing: Migration[] = [{ sql: "CREATE TABLE a (x INTEGER);" }, { sql: "CREATE TABLE b (x INTEGER); SELECT * FROM missing;" }];
    await expect(migrate(db, failing)).rejects.toThrow();
    expect(await db.get("PRAGMA user_version")).toEqual({ user_version: 1 });
    expect(await db.get("SELECT name FROM sqlite_master WHERE name = 'b'")).toBeNull();
  });
});

describe("tables read from the schema", () => {
  it("lists every table but device_value for a wipe", async () => {
    const db = openNodeDb();
    await migrate(db);
    const tables = await dataTables(db);
    const all = (await db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'")).map((r) => r.name);
    expect(tables).not.toContain("device_value");
    expect(tables.sort()).toEqual(all.filter((name) => name !== "device_value").sort());
  });

  it("starts the clock after this device's stamps, and after the others' at most the skew cap ahead", async () => {
    const db = openNodeDb();
    await migrate(db);
    const now = 1_000_000_000_000;
    expect(await lastStamp(db, "dme", now)).toBe(0);
    await db.exec(`INSERT INTO user_row (kind, key, value, updated_at, updated_by) VALUES ('todo', 'a', '{}', ${now - 5}, 'dme')`);
    await db.exec(`INSERT INTO document_state (id, updated_at, seen_at, seen_t, seen_by) VALUES ('7', 1, 1, ${now - 2}, 'dme')`);
    expect(await lastStamp(db, "dme", now)).toBe(now - 2);
    // Another device's row a day ahead counts only up to ten minutes ahead of now, as when a sync merged it.
    await db.exec(`INSERT INTO user_row (kind, key, value, updated_at, updated_by) VALUES ('todo', 'b', '{}', ${now + 86_400_000}, 'dother')`);
    expect(await lastStamp(db, "dme", now)).toBe(now + 600_000);
    await db.exec(`INSERT INTO document_state (id, updated_at, seen_at, seen_t, seen_by) VALUES ('8', 1, 1, ${now + 60_000}, 'dother')`);
    expect(await lastStamp(db, "dme", now + 86_400_000)).toBe(now + 86_400_000);
  });
});
