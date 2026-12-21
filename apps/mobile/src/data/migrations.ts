/**
 * Database migration runner for SQLite (`PRAGMA user_version`); schema SQL lives in `@studium-autopilot/bridge/schema`.
 */
import { APP_MIGRATIONS as MIGRATIONS, type Migration } from "@studium-autopilot/bridge/schema";
import type { Db } from "./db";

export { MIGRATIONS, type Migration };

/** `device_value` key: the oldest schema version that can read this database (the last migration that broke older readers). */
export const SCHEMA_FLOOR_KEY = "schemaFloor";

/** The database was migrated past a change this app can't read; only a newer app opens it. */
export class NewerDatabaseError extends Error {
  constructor(
    readonly version: number,
    readonly floor: number,
    readonly known: number,
  ) {
    super(`Database version ${version} needs app schema ${floor}; this app knows ${known}`);
    this.name = "NewerDatabaseError";
  }
}

/**
 * Brings the database to this app's version. A newer database opens unchanged when every migration past this app's version
 * only added: an over-the-air update may run migrations and then be rolled back to an older bundle (expo-updates does that
 * after a crash at launch), and that bundle must still start.
 */
export async function migrate(db: Db, migrations: readonly Migration[] = MIGRATIONS): Promise<number> {
  const row = await db.get<{ user_version: number }>("PRAGMA user_version");
  const current = row?.user_version ?? 0;
  if (current > migrations.length) {
    const stored = await db.get<{ value: string }>("SELECT value FROM device_value WHERE key = ?", [SCHEMA_FLOOR_KEY]);
    const floor = stored ? Number(stored.value) : 1;
    if (!(floor <= migrations.length)) throw new NewerDatabaseError(current, floor, migrations.length);
    return current;
  }
  for (let version = current; version < migrations.length; version++) {
    const migration = migrations[version] as Migration;
    await db.transaction(async (tx) => {
      await tx.exec(migration.sql);
      if (migration.breaksOlder) {
        await tx.run("INSERT OR REPLACE INTO device_value (key, value) VALUES (?, ?)", [
          SCHEMA_FLOOR_KEY,
          String(version + 1),
        ]);
      }
      await tx.exec(`PRAGMA user_version = ${version + 1}`);
    });
  }
  return migrations.length;
}

/** Every table but `device_value`, read from the schema itself: what leaving demo mode empties (`services/reset.ts`). */
export async function dataTables(db: Db): Promise<string[]> {
  const rows = await db.all<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite%' AND name <> 'device_value' ORDER BY name",
  );
  return rows.map((row) => row.name);
}
