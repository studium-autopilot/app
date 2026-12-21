import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "./db";

// expo-sqlite over `node:sqlite` on real files, so the log's size is SQLite's own; the platform and the app's background are set here.
const device = vi.hoisted(() => ({
  os: "android",
  directory: "",
  setups: [] as string[],
  listeners: new Set<(state: string) => void>(),
}));
vi.mock("react-native", () => ({
  Platform: {
    get OS() {
      return device.os;
    },
  },
  AppState: {
    addEventListener: (_type: string, listener: (state: string) => void) => {
      device.listeners.add(listener);
      return { remove: () => device.listeners.delete(listener) };
    },
  },
}));
vi.mock("expo-sqlite", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  return {
    defaultDatabaseDirectory: device.directory,
    openDatabaseAsync: async (name: string, _options: unknown, directory: string) => {
      const database = new DatabaseSync(join(directory, name));
      let first = true;
      return {
        execAsync: async (sql: string) => {
          if (first) device.setups.push(sql);
          first = false;
          database.exec(sql);
        },
        runAsync: async (sql: string, params: never[]) => ({
          changes: Number(database.prepare(sql).run(...params).changes),
        }),
        getAllAsync: async (sql: string, params: never[]) => database.prepare(sql).all(...params),
        getFirstAsync: async (sql: string, params: never[]) => database.prepare(sql).get(...params) ?? null,
        closeAsync: async () => database.close(),
      };
    },
  };
});

device.directory = mkdtempSync(join(tmpdir(), "expo-db-"));
const { openExpoDb } = await import("./expoDb");

const MB = 1024 * 1024;
let opened = 0;
const size = (name: string, suffix = ""): number => statSync(join(device.directory, name + suffix)).size;

/** The largest write the app makes: three heavy years' ratings, cards and caches (about 20 MB) in one transaction. */
async function heavyHistory(): Promise<{ db: Db; name: string }> {
  const name = `heavy-${++opened}.db`;
  const db = await openExpoDb(name);
  await db.exec("CREATE TABLE history (text TEXT NOT NULL)");
  await db.transaction((tx) =>
    tx.run(
      "WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 32000) INSERT INTO history SELECT hex(randomblob(315)) FROM n",
    ),
  );
  expect(size(name)).toBeGreaterThan(20 * MB);
  return { db, name };
}

const goToBackground = (): void => device.listeners.forEach((listener) => listener("background"));

describe("the device database's log", () => {
  beforeEach(() => {
    device.setups.length = 0;
    device.listeners.clear();
  });
  afterAll(() => rmSync(device.directory, { recursive: true, force: true }));

  it("on Android, after the heavy history went in at once, is empty once the app is in the background, so the backup stays under 25 MB", async () => {
    device.os = "android";
    const { db, name } = await heavyHistory();
    goToBackground();
    await db.get("SELECT 1"); // the checkpoint waits in the queue
    expect(size(name, "-wal")).toBeLessThanOrEqual(4 * MB);
    expect(size(name) + size(name, "-wal")).toBeLessThan(25 * MB);
    await db.close();
  });

  it("on Android, after the heavy history and the next checkpoint, is at most 4 MB at the next write while the app stays open", async () => {
    device.os = "android";
    const { db, name } = await heavyHistory();
    await db.run("INSERT INTO history VALUES ('after')");
    expect(size(name, "-wal")).toBeLessThanOrEqual(4 * MB);
    await db.close();
  });

  it("on Android, stops listening for the background once the database closed", async () => {
    device.os = "android";
    const db = await openExpoDb(`closed-${++opened}.db`);
    expect(device.listeners.size).toBe(1);
    await db.close();
    expect(device.listeners.size).toBe(0);
  });

  it("on iOS, keeps the setup it always had and doesn't listen for the background", async () => {
    device.os = "ios";
    const db = await openExpoDb(`ios-${++opened}.db`);
    expect(device.setups).toEqual([
      "PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;",
    ]);
    expect(await db.get("PRAGMA journal_size_limit")).toEqual({ journal_size_limit: -1 });
    expect(device.listeners.size).toBe(0);
    await db.close();
  });
});
