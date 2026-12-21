import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { APP_MIGRATIONS as MIGRATIONS } from "@studium-autopilot/bridge/schema";
import { createDatabases } from "./database";

const folders: string[] = [];
const folder = () => {
  const made = mkdtempSync(join(tmpdir(), "sa-desktop-sql-"));
  folders.push(made);
  return made;
};
afterEach(() => folders.splice(0).forEach((made) => rmSync(made, { recursive: true, force: true })));

const SEARCH_SCHEMA = `
CREATE TABLE IF NOT EXISTS document (number INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE, sha256 TEXT NOT NULL);
CREATE VIRTUAL TABLE IF NOT EXISTS page USING fts5(text, tokenize = 'unicode61 remove_diacritics 2');`;

describe("SQL hardening", () => {
  it("restricts virtual tables to FTS5 in search, enforces defensive mode, and still runs app migrations", () => {
    const databases = createDatabases(folder());
    const [app, search] = [databases.open("app"), databases.open("search")];
    databases.exec(search, SEARCH_SCHEMA);
    expect(() => databases.exec(app, "CREATE VIRTUAL TABLE t USING fts5(x)")).toThrow(/not authorized/);
    expect(() => databases.exec(search, "CREATE VIRTUAL TABLE t USING rtree(id, a, b)")).toThrow(
      /not authorized|no such module/,
    );
    expect(() => databases.exec(search, "PRAGMA writable_schema = ON")).toThrow(/not authorized/);
    expect(() => databases.exec(search, "PRAGMA trusted_schema = ON")).toThrow(/not authorized/);
    expect(() => databases.exec(search, "UPDATE page_data SET block = x'00'")).toThrow();

    for (const migration of MIGRATIONS) databases.exec(app, migration.sql);
    expect(databases.all(app, "SELECT name FROM sqlite_master WHERE name = 'device_value'", [])).toHaveLength(1);
    databases.closeAll();
  });
});
