/**
 * The app's two SQLite files in its app-data folder, on Node's built-in `node:sqlite` (Electron 45 ships Node 24 with it, FTS5
 * included): the same driver the app's tests use (`apps/mobile/src/data/testing/nodeDb.ts`), and no native module to rebuild for
 * Electron. The renderer sends raw statements; `serialDb` there makes transactions (BEGIN IMMEDIATE … COMMIT on this one
 * connection) and keeps every other call out while one runs.
 *
 * Whatever the renderer sends touches no file but these two: SQLite's authorizer (`authorize`), consulted by the engine for every
 * statement as it is compiled, refuses `ATTACH` (which `VACUUM INTO` raises too, and which would read or write any path), every
 * PRAGMA but the few the app uses, `load_extension` (also off by node:sqlite's default) and every virtual table but the search
 * index's FTS5 ones. Each connection is also in SQLite's defensive mode (no writes to `sqlite_master` or a shadow table that could
 * corrupt the file) with `trusted_schema` off (no function or virtual table run from the schema itself).
 */
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync, constants, type SQLInputValue, type StatementSync } from "node:sqlite";
import type { DesktopDbName } from "../../../../mobile/src/native/desktopBridge";

export type SqlValue = string | number | null | Uint8Array;

const FILES: Readonly<Record<DesktopDbName, string>> = { app: "studium.db", search: "search.db" };
const appDatabaseFile = (folder: string): string => join(folder, FILES.app);

/**
 * SQLite's answers for a file another program holds for a moment (a scanner or a backup tool that opened it without sharing, or
 * a connection that keeps its lock): busy, locked, can't open. Such a file is read again before it counts as unreadable.
 */
// SQLITE_BUSY, SQLITE_LOCKED, SQLITE_CANTOPEN: node:sqlite's `constants` has no result codes.
const HELD_CODES: ReadonlySet<number> = new Set([5, 6, 14]);
/**
 * A held file is read this often, this long apart, then counts as unreadable: about 2 s for a lock, longer for a file held without
 * sharing, where SQLite waits inside each read too (about 16 s in all). The window isn't shown yet.
 */
const HELD_READS = 10;
const HELD_PAUSE_MS = 200;

const pauseSync = (ms: number): void => void Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

const heldNow = (error: unknown): boolean => {
  const code = (error as { errcode?: unknown } | null)?.errcode;
  return typeof code === "number" && HELD_CODES.has(code & 0xff);
};

/** SQLITE_ERROR, the code of "no such table": a file whose first start ended before its tables were made. */
const NO_TABLE_CODE = 1;

/** What `studium.db` says about this install, read before anything opens it. */
export type AppDatabaseState = "missing" | "no-device-id" | "has-device-id" | "unreadable";

/** What `file` holds, or "held" while another program holds it. */
function stateOf(file: string): AppDatabaseState | "held" {
  let database: DatabaseSync | null = null;
  try {
    database = new DatabaseSync(file, { readOnly: true });
    const row = database.prepare("SELECT value FROM device_value WHERE key = 'deviceId'").get() as { value?: unknown } | undefined;
    // The page keeps it as JSON (`saveDeviceValue`) and takes a missing, unreadable or empty one for none (`loadDeviceValues`).
    const id = typeof row?.value === "string" ? (JSON.parse(row.value) as unknown) : null;
    return id ? "has-device-id" : "no-device-id";
  } catch (error) {
    if (error instanceof SyntaxError) return "no-device-id";
    if (heldNow(error)) return "held";
    const code = (error as { errcode?: unknown } | null)?.errcode;
    return code === NO_TABLE_CODE && /no such table/i.test(String((error as Error).message)) ? "no-device-id" : "unreadable";
  } finally {
    database?.close();
  }
}

/**
 * The app's database at this start: no `studium.db`, one without a device id (its first start ended before the id was kept, or the
 * student emptied it), one with it, or one that can't be read (held by another program past its reads, damaged, refused). A file
 * another program holds is read again for about 2 s first. `pause` blocks for its milliseconds (tests pass their own).
 */
export function appDatabaseState(folder: string, pause: (ms: number) => void = pauseSync): AppDatabaseState {
  const file = appDatabaseFile(folder);
  for (let read = 1; ; read++) {
    if (!existsSync(file)) return "missing";
    const state = stateOf(file);
    if (state !== "held") return state;
    if (read === HELD_READS) return "unreadable";
    pause(HELD_PAUSE_MS);
  }
}

/**
 * Whether the app's data in `folder` is new at this start, as the page decides it (`openRuntime`: a database without a device
 * id is a new install): no `studium.db`, or one without a device id. Then a relay space in the vault is an earlier install's,
 * cleared and never reused (`relay/mainRelay.ts`). A file that is there but can't be read is not new: a scanner or a backup tool
 * holding it must never cost a live space its key, which nothing could bring back.
 */
export function isNewAppDatabase(folder: string, pause: (ms: number) => void = pauseSync): boolean {
  const state = appDatabaseState(folder, pause);
  return state === "missing" || state === "no-device-id";
}

interface Open {
  database: DatabaseSync;
  statements: Map<string, StatementSync>;
}

export interface Databases {
  open(name: DesktopDbName): number;
  exec(handle: number, sql: string): void;
  run(handle: number, sql: string, params: readonly SqlValue[]): number;
  all(handle: number, sql: string, params: readonly SqlValue[]): unknown[];
  get(handle: number, sql: string, params: readonly SqlValue[]): unknown;
  close(handle: number): void;
  closeAll(): void;
}

const isSqlValue = (value: unknown): value is SqlValue =>
  value === null || typeof value === "string" || typeof value === "number" || value instanceof Uint8Array;

/** The parameters the renderer sent, checked: an array of SQLite values, nothing else. */
export function sqlParams(params: unknown): SqlValue[] {
  if (!Array.isArray(params) || !params.every(isSqlValue)) throw new TypeError("SQL parameters must be strings, numbers, null or bytes");
  return params;
}

/** The PRAGMAs the app's migrations and drivers run (`apps/mobile/src/data`), and FTS5's own read of `data_version`; none names a file. */
const PRAGMAS = new Set(["busy_timeout", "data_version", "foreign_keys", "journal_mode", "synchronous", "user_version"]);

/** The virtual table modules the search index makes (`data/searchIndex.ts`); the app's database makes none. */
const SEARCH_MODULES = new Set(["fts5", "fts5vocab"]);

/** Prepared statements kept per connection: the renderer's SQL is the key, so an endless stream of new texts can't fill memory. */
export const MAX_STATEMENTS = 500;

/**
 * The engine's question for each action of a statement being compiled: deny ATTACH (any path, also inside `VACUUM INTO` and plain
 * `VACUUM`, which the app never runs), DETACH, PRAGMAs off the list, `load_extension` and virtual tables but FTS5's in the search
 * index (another module reaches code the app never uses); a denied statement throws "not authorized".
 */
const authorizer = (name: DesktopDbName) => (action: number, first: string | null, second: string | null): number => {
  const { SQLITE_OK, SQLITE_DENY } = constants;
  switch (action) {
    case constants.SQLITE_ATTACH:
    case constants.SQLITE_DETACH:
      return SQLITE_DENY;
    case constants.SQLITE_CREATE_VTABLE:
      return name === "search" && second !== null && SEARCH_MODULES.has(second.toLowerCase()) ? SQLITE_OK : SQLITE_DENY;
    case constants.SQLITE_PRAGMA:
      return first !== null && PRAGMAS.has(first.toLowerCase()) ? SQLITE_OK : SQLITE_DENY;
    case constants.SQLITE_FUNCTION:
      return second?.toLowerCase() === "load_extension" ? SQLITE_DENY : SQLITE_OK;
    default:
      return SQLITE_OK;
  }
};

// Rows come with a null prototype; a plain object crosses the bridge the same in every Electron version.
const plain = (row: unknown) => ({ ...(row as object) });

export function createDatabases(folder: string): Databases {
  mkdirSync(folder, { recursive: true });
  const byName = new Map<DesktopDbName, number>();
  const handles = new Map<number, Open>();
  let next = 1;

  const opened = (handle: number): Open => {
    const entry = handles.get(handle);
    if (!entry) throw new Error("database is not open");
    return entry;
  };
  const prepared = (handle: number, sql: string): StatementSync => {
    const entry = opened(handle);
    let statement = entry.statements.get(sql);
    if (!statement) {
      statement = entry.database.prepare(sql);
      // The oldest goes first (a Map keeps the order statements came in); the app's own few hundred stay.
      if (entry.statements.size >= MAX_STATEMENTS) entry.statements.delete(entry.statements.keys().next().value as string);
      entry.statements.set(sql, statement);
    }
    return statement;
  };
  const values = (params: readonly SqlValue[]): SQLInputValue[] => [...params];

  return {
    open(name) {
      if (!(name in FILES)) throw new TypeError("unknown database");
      const known = byName.get(name);
      if (known !== undefined) return known;
      const database = new DatabaseSync(join(folder, FILES[name]));
      // Before the authorizer, which refuses this PRAGMA to the renderer. `enableDefensive` came with Node 24.
      (database as DatabaseSync & { enableDefensive?(on: boolean): void }).enableDefensive?.(true);
      database.exec("PRAGMA trusted_schema = OFF;");
      database.setAuthorizer(authorizer(name));
      database.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON;");
      const handle = next++;
      handles.set(handle, { database, statements: new Map() });
      byName.set(name, handle);
      return handle;
    },
    exec: (handle, sql) => opened(handle).database.exec(sql),
    run: (handle, sql, params) => Number(prepared(handle, sql).run(...values(params)).changes),
    all: (handle, sql, params) => prepared(handle, sql).all(...values(params)).map(plain),
    get(handle, sql, params) {
      const row = prepared(handle, sql).get(...values(params));
      return row === undefined ? null : plain(row);
    },
    close(handle) {
      const entry = handles.get(handle);
      if (!entry) return;
      handles.delete(handle);
      for (const [name, value] of byName) if (value === handle) byName.delete(name);
      entry.database.close();
    },
    closeAll() {
      for (const handle of [...handles.keys()]) this.close(handle);
    },
  };
}
