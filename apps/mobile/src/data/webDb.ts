/**
 * Web harness only (`scripts/web-shot.mjs`): the `Db` on sql.js, in memory. The asm.js build needs no `.wasm` asset for Metro to
 * serve. sql.js has no FTS5, so the search index's virtual tables become plain tables of the same columns: the schema loads and
 * the app runs, but full-text search over documents finds nothing on web.
 */
import initSqlJs from "sql.js/dist/sql-asm.js";
import { serialDb, type Db, type SqlParams } from "./db";

let engine: ReturnType<typeof initSqlJs> | null = null;

const withoutFts = (sql: string) =>
  sql
    .replace(
      /CREATE VIRTUAL TABLE IF NOT EXISTS page USING fts5\([^)]*\)/,
      "CREATE TABLE IF NOT EXISTS page (text TEXT)",
    )
    .replace(
      /CREATE VIRTUAL TABLE IF NOT EXISTS word USING fts5vocab\([^)]*\)/,
      "CREATE TABLE IF NOT EXISTS word (term TEXT, doc INTEGER, cnt INTEGER)",
    );

export async function openWebDb(): Promise<Db> {
  engine ??= initSqlJs();
  const database = new (await engine).Database();
  database.exec("PRAGMA foreign_keys = ON;");
  const rows = <T>(sql: string, params: SqlParams, limit = Infinity): T[] => {
    const statement = database.prepare(sql);
    try {
      statement.bind([...params]);
      const out: T[] = [];
      while (out.length < limit && statement.step()) out.push(statement.getAsObject() as T);
      return out;
    } finally {
      statement.free();
    }
  };
  return serialDb({
    exec: async (sql) => void database.exec(withoutFts(sql)),
    run: async (sql, params) => {
      rows(sql, params);
      return database.getRowsModified();
    },
    all: async <T>(sql: string, params: SqlParams) => rows<T>(sql, params),
    get: async <T>(sql: string, params: SqlParams) => rows<T>(sql, params, 1)[0] ?? null,
    close: async () => database.close(),
  });
}
