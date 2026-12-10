import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { MIGRATIONS } from "../../../../mobile/src/data/migrations";
import { MAX_STATEMENTS, createDatabases } from "./database";

const folders: string[] = [];
const folder = () => {
  const made = mkdtempSync(join(tmpdir(), "sa-desktop-sql-"));
  folders.push(made);
  return made;
};
afterEach(() => folders.splice(0).forEach((made) => rmSync(made, { recursive: true, force: true })));

const SEARCH_SCHEMA = `
CREATE TABLE IF NOT EXISTS document (number INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE, sha256 TEXT NOT NULL);
CREATE VIRTUAL TABLE IF NOT EXISTS page USING fts5(text, tokenize = 'unicode61 remove_diacritics 2');
CREATE VIRTUAL TABLE IF NOT EXISTS word USING fts5vocab(page, 'row');`;

describe("the renderer's SQL", () => {
  it("makes no virtual table but the search index's FTS5 ones, and none in the app's database", () => {
    const databases = createDatabases(folder());
    const [app, search] = [databases.open("app"), databases.open("search")];
    databases.exec(search, SEARCH_SCHEMA);
    for (const sql of ["CREATE VIRTUAL TABLE t USING fts5(x)", "CREATE VIRTUAL TABLE t USING rtree(id, a, b)"]) {
      expect(() => databases.exec(app, sql), sql).toThrow(/not authorized/);
    }
    for (const sql of ["CREATE VIRTUAL TABLE t USING rtree(id, a, b)", "CREATE VIRTUAL TABLE t USING fts3tokenize(simple)", "CREATE VIRTUAL TABLE t USING fts4(x)"]) {
      expect(() => databases.exec(search, sql), sql).toThrow(/not authorized|no such module/);
    }
    databases.closeAll();
  });

  it("can't write the schema table or an FTS5 shadow table directly (defensive mode), nor turn trusted_schema back on", () => {
    const databases = createDatabases(folder());
    const search = databases.open("search");
    databases.exec(search, SEARCH_SCHEMA);
    expect(() => databases.exec(search, "PRAGMA writable_schema = ON")).toThrow(/not authorized/);
    expect(() => databases.exec(search, "PRAGMA trusted_schema = ON")).toThrow(/not authorized/);
    expect(() => databases.exec(search, "UPDATE page_data SET block = x'00'")).toThrow();
    databases.closeAll();
  });

  it("still runs every migration of the app and the search index", () => {
    const databases = createDatabases(folder());
    const app = databases.open("app");
    for (const migration of MIGRATIONS) databases.exec(app, migration.sql);
    expect(databases.all(app, "SELECT name FROM sqlite_master WHERE name = 'device_value'", [])).toHaveLength(1);
    const search = databases.open("search");
    databases.exec(search, SEARCH_SCHEMA);
    databases.run(search, "INSERT INTO page (rowid, text) VALUES (?, ?)", [10_001, "Bilanzierung nach HGB"]);
    expect(databases.all(search, "SELECT rowid FROM page WHERE page MATCH ?", ["bilanzierung"])).toEqual([{ rowid: 10_001 }]);
    expect(databases.all(search, "SELECT term FROM word WHERE term = ?", ["hgb"])).toEqual([{ term: "hgb" }]);
    databases.closeAll();
  });

  it("keeps at most MAX_STATEMENTS prepared statements: an endless stream of new texts can't fill the main process", () => {
    const databases = createDatabases(folder());
    const app = databases.open("app");
    for (let i = 0; i < MAX_STATEMENTS + 50; i++) expect(databases.get(app, `SELECT ${i} AS n`, [])).toEqual({ n: i });
    expect(databases.get(app, "SELECT 0 AS n", [])).toEqual({ n: 0 });
    databases.closeAll();
  });
});
