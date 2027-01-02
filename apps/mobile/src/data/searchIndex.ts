/**
 * The search index (`SearchIndex`, packages/uni/src/documents/search.ts) on SQLite FTS5, in a database file of its own: it is
 * rebuilt from the PDFs on the device, so it stays out of the backup (`data/expoDb.ts` excludes its folder) and the main
 * database stays small. Words are split at everything but letters and digits and folded to lower case without diacritics
 * (`unicode61 remove_diacritics 2`); `word` lists every indexed word with the number of pages it is on. Pages are ranked by
 * BM25 (`rank`). A page's rowid is `document number × 10,000 + page`, so a document's pages are one rowid range.
 */
import { MARK_END, MARK_START, type IndexedPage, type SearchIndex } from "@studium-autopilot/uni";
import type { Db } from "./db";

const SCHEMA = `
CREATE TABLE IF NOT EXISTS document (number INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE, sha256 TEXT NOT NULL);
CREATE VIRTUAL TABLE IF NOT EXISTS page USING fts5(text, tokenize = 'unicode61 remove_diacritics 2');
CREATE VIRTUAL TABLE IF NOT EXISTS word USING fts5vocab(page, 'row');`;

const PAGES = 10_000;
/** Words around the matches in a snippet. */
const SNIPPET_WORDS = 16;

const quote = (word: string) => `"${word.replace(/"/g, '""')}"`;

export interface AppSearchIndex extends SearchIndex {
  close(): Promise<void>;
  /** The text of a document's first `count` pages, in order (an own chapter list's suggestions read contents pages there). */
  firstPages(documentId: string, count: number): Promise<string[]>;
  /** How many pages an indexed document has; null when it isn't indexed or has no text. */
  pageCount(documentId: string): Promise<number | null>;
  /** The text of every page of a document, in order; [] when it isn't indexed (the assistant's document text). */
  allPages(documentId: string): Promise<string[]>;
}

export async function openSearchIndex(db: Db): Promise<AppSearchIndex> {
  await db.exec(SCHEMA);
  const numberOf = async (tx: Db, id: string) =>
    (await tx.get<{ number: number }>("SELECT number FROM document WHERE id = ?", [id]))?.number ?? null;
  const dropPages = (tx: Db, number: number) =>
    tx.run("DELETE FROM page WHERE rowid BETWEEN ? AND ?", [number * PAGES, number * PAGES + PAGES - 1]);

  return {
    async versions() {
      const rows = await db.all<{ id: string; sha256: string }>("SELECT id, sha256 FROM document");
      return new Map(rows.map((row) => [row.id, row.sha256]));
    },
    put: (id, sha256, pages) =>
      db.transaction(async (tx) => {
        let number = await numberOf(tx, id);
        if (number === null) {
          await tx.run("INSERT INTO document (id, sha256) VALUES (?, ?)", [id, sha256]);
          number = (await numberOf(tx, id)) ?? 0;
        } else {
          await dropPages(tx, number);
          await tx.run("UPDATE document SET sha256 = ? WHERE number = ?", [sha256, number]);
        }
        for (const [index, text] of pages.slice(0, PAGES - 1).entries()) {
          await tx.run("INSERT INTO page (rowid, text) VALUES (?, ?)", [number * PAGES + index + 1, text]);
        }
      }),
    async withoutText() {
      const rows = await db.all<{ id: string }>(
        "SELECT id FROM document WHERE NOT EXISTS (SELECT 1 FROM page WHERE page.rowid = document.number * ? + 1)",
        [PAGES],
      );
      return new Set(rows.map((row) => row.id));
    },
    remove: (id) =>
      db.transaction(async (tx) => {
        const number = await numberOf(tx, id);
        if (number === null) return;
        await dropPages(tx, number);
        await tx.run("DELETE FROM document WHERE number = ?", [number]);
      }),
    clear: () =>
      db.transaction(async (tx) => {
        await tx.run("DELETE FROM page", []);
        await tx.run("DELETE FROM document", []);
      }),
    close: () => db.close(),
    async firstPages(id, count) {
      const number = await numberOf(db, id);
      if (number === null) return [];
      const last = Math.min(Math.max(0, Math.floor(count)), PAGES - 1);
      const rows = await db.all<{ text: string }>("SELECT text FROM page WHERE rowid BETWEEN ? AND ? ORDER BY rowid", [
        number * PAGES + 1,
        number * PAGES + last,
      ]);
      return rows.map((row) => row.text);
    },
    allPages: async (id) => {
      const number = await numberOf(db, id);
      if (number === null) return [];
      const rows = await db.all<{ text: string }>("SELECT text FROM page WHERE rowid BETWEEN ? AND ? ORDER BY rowid", [
        number * PAGES + 1,
        number * PAGES + PAGES - 1,
      ]);
      return rows.map((row) => row.text);
    },
    async pageCount(id) {
      const number = await numberOf(db, id);
      if (number === null) return null;
      const row = await db.get<{ last: number | null }>(
        "SELECT max(rowid) AS last FROM page WHERE rowid BETWEEN ? AND ?",
        [number * PAGES, number * PAGES + PAGES - 1],
      );
      return row?.last ? row.last - number * PAGES : null;
    },
    async wordsContaining(part, limit) {
      const rows = await db.all<{ term: string }>(
        "SELECT term FROM word WHERE instr(term, ?) > 0 ORDER BY doc DESC LIMIT ?",
        [part, limit],
      );
      return rows.map((row) => row.term);
    },
    async wordsOfLength(min, max, limit) {
      const rows = await db.all<{ term: string }>(
        "SELECT term FROM word WHERE length(term) BETWEEN ? AND ? ORDER BY doc DESC LIMIT ?",
        [min, max, limit],
      );
      return rows.map((row) => row.term);
    },
    async pages(groups, limit) {
      // An empty group would make the query `()`, which FTS5 refuses: nothing to look for finds nothing.
      if (groups.length === 0 || groups.some((group) => group.length === 0)) return [];
      const match = groups.map((group) => `(${group.map(quote).join(" OR ")})`).join(" AND ");
      const rows = await db.all<{ rowid: number; snippet: string }>(
        "SELECT rowid, snippet(page, 0, ?, ?, '…', ?) AS snippet FROM page WHERE page MATCH ? ORDER BY rank LIMIT ?",
        [MARK_START, MARK_END, SNIPPET_WORDS, match, limit],
      );
      const ids = new Map(
        (await db.all<{ number: number; id: string }>("SELECT number, id FROM document")).map((row) => [
          row.number,
          row.id,
        ]),
      );
      return rows.flatMap((row): IndexedPage[] => {
        const documentId = ids.get(Math.floor(row.rowid / PAGES));
        return documentId === undefined ? [] : [{ documentId, page: row.rowid % PAGES, snippet: row.snippet }];
      });
    },
  };
}
