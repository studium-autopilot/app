/**
 * Search in documents: "where was the slide on X?" across every module. The app keeps the page text of every downloaded PDF in a
 * word index (SQLite FTS5 in the app, `SearchIndex`); this file decides what a query means and keeps the index up to date.
 *
 * - A query word finds every indexed word that contains it ("kosten" → Grenzkosten, Kostenfunktion), case and diacritics
 *   ignored, so German compounds work as in Obsidian's search. All query words must occur on a page.
 * - A word that occurs nowhere gets typo tolerance: the most widespread indexed word one edit away (two from 9 letters), and the
 *   result says what it searched for instead.
 * - Pages are ranked by BM25 in the index; a document ranks by its best pages, and a match in the title ranks first. Titles of
 *   every listed document count, so files without text (scans, slides as images, not yet downloaded) are found by name.
 *
 * Measured on a semester of real slides (3,343 pages, 1 KB of text each): the index is 1.8 times the text, a query takes
 * 20–50 ms on a PC, a typo fallback about 0.3 s.
 */
import { foldForSearch, type Clock } from "@studium-autopilot/core";
import type { PageTexts } from "./fileSystem";
import type { DocumentStore } from "./store";
import { documentPath, hasFile, loadTree } from "./tree";
import type { DocumentRow } from "./types";

export interface SearchIndex {
  /** The indexed version (sha256) of every document. */
  versions(): Promise<Map<string, string>>;
  /**
   * Replaces a document's pages (1-based in order); no pages records a file that gave no text, so it is read again only once per
   * start of the app (`withoutText`).
   */
  put(documentId: string, sha256: string, pages: readonly string[]): Promise<void>;
  /** The documents recorded without a page: nothing to read in them, or their reading failed. A scan has its empty pages. */
  withoutText(): Promise<Set<string>>;
  remove(documentId: string): Promise<void>;
  clear(): Promise<void>;
  /** Indexed words (folded as `foldForSearch` does) that contain `part`, those on the most pages first. */
  wordsContaining(part: string, limit: number): Promise<string[]>;
  /** Indexed words of these lengths, those on the most pages first: the candidates for typo tolerance. */
  wordsOfLength(min: number, max: number, limit: number): Promise<string[]>;
  /** Pages holding one word of every group, best first, with a snippet whose matches sit between `MARK_START` and `MARK_END`. */
  pages(groups: readonly (readonly string[])[], limit: number): Promise<IndexedPage[]>;
}

export interface IndexedPage {
  documentId: string;
  page: number;
  snippet: string;
}

export const MARK_START = "\u0002";
export const MARK_END = "\u0003";

/** A snippet and where its matches are, as [start, end) offsets into `text`. */
export interface Snippet {
  text: string;
  marks: readonly (readonly [number, number])[];
}

export interface SearchHit {
  documentId: string;
  /** Every query word occurs in the title. */
  titleMatch: boolean;
  /** The best pages with matches, at most five. */
  pages: readonly { page: number; snippet: Snippet }[];
  /** Every page with matches the search found in this document; more than `pages` holds when it cut them. */
  pageCount: number;
}

export type SearchResult =
  /** No word of at least 3 letters. */
  | { kind: "too-short" }
  | {
      kind: "ok";
      hits: SearchHit[];
      /** Documents found beyond `hits`, which holds the best 50. */
      more: number;
      /**
       * False when the search stopped at its page limit (300 pages): then there may be more documents and pages than counted,
       * and the student should search more precisely.
       */
      complete: boolean;
      /** Query words that occur nowhere, and the indexed word searched for instead. */
      corrected: { term: string; word: string }[];
      /** Downloaded PDFs whose text isn't in the index yet; none the index can't read (`updateSearchIndex`). */
      unindexed: number;
    };

const MIN_TERM = 3;
const MAX_WORDS_PER_TERM = 128;
const MAX_PAGES = 300;
const MAX_HITS = 50;
const PAGES_PER_HIT = 5;
const TYPO_CANDIDATES = 20_000;

/** The distinct words of a query, folded; the index splits text the same way, at everything but letters and digits. */
function queryTerms(query: string): string[] {
  return [
    ...new Set(
      foldForSearch(query)
        .split(/[^\p{L}\p{N}]+/u)
        .filter((term) => term !== ""),
    ),
  ];
}

/** Optimal string alignment distance (insertions, deletions, substitutions, swaps of neighbours), or `max + 1` once over `max`. */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before: number[] = [];
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let value = Math.min((previous[j] ?? 0) + 1, (current[j - 1] ?? 0) + 1, (previous[j - 1] ?? 0) + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        value = Math.min(value, (before[j - 2] ?? 0) + 1);
      current[j] = value;
      best = Math.min(best, value);
    }
    if (best > max) return max + 1;
    before = previous;
    previous = current;
  }
  return previous[b.length] ?? max + 1;
}

/** Typos allowed in a word of this length: none below 5 letters, one up to 8, two from 9 (as common search engines do). */
const typosFor = (length: number) => (length < 5 ? 0 : length < 9 ? 1 : 2);

async function closestWord(index: SearchIndex, term: string): Promise<string | null> {
  const typos = typosFor(term.length);
  if (typos === 0) return null;
  let best: { word: string; distance: number } | null = null;
  for (const word of await index.wordsOfLength(term.length - typos, term.length + typos, TYPO_CANDIDATES)) {
    const distance = editDistance(term, word, typos);
    // Words come most widespread first, so the first one at the smallest distance wins a tie.
    if (distance <= typos && (best === null || distance < best.distance)) best = { word, distance };
  }
  return best?.word ?? null;
}

export function parseSnippet(marked: string): Snippet {
  const marks: [number, number][] = [];
  let text = "";
  let start = -1;
  for (const char of marked) {
    if (char === MARK_START) start = text.length;
    else if (char === MARK_END && start >= 0) {
      marks.push([start, text.length]);
      start = -1;
    } else text += char;
  }
  return { text, marks };
}

/** Searches the page text of downloaded PDFs and the titles of all listed documents. */
export async function searchDocuments(store: DocumentStore, index: SearchIndex, query: string): Promise<SearchResult> {
  const terms = queryTerms(query);
  if (!terms.some((term) => term.length >= MIN_TERM)) return { kind: "too-short" };
  const corrected: { term: string; word: string }[] = [];
  const groups: string[][] = [];
  for (const term of terms) {
    // Short words would contain half the vocabulary: they match only as whole words.
    const words = term.length >= MIN_TERM ? await index.wordsContaining(term, MAX_WORDS_PER_TERM) : [term];
    if (words.length === 0) {
      const word = await closestWord(index, term);
      if (word !== null) corrected.push({ term, word });
      groups.push(word === null ? [] : [word]);
    } else {
      groups.push(words);
    }
  }
  const [rows, versions] = await Promise.all([store.documents(), index.versions()]);
  const byId = new Map(rows.map((row) => [row.id, row]));
  const pages = groups.every((group) => group.length > 0) ? await index.pages(groups, MAX_PAGES) : [];

  // Page hits in rank order first, so a document's place among them is its best page's.
  const hits = new Map<string, SearchHit & { pages: { page: number; snippet: Snippet }[] }>();
  for (const page of pages) {
    const row = byId.get(page.documentId);
    // The index may still hold a file the student deleted or a version that was replaced: the next update removes it.
    if (!row || !hasFile(row) || versions.get(row.id) !== row.sha256) continue;
    const hit = hits.get(row.id) ?? { documentId: row.id, titleMatch: false, pages: [], pageCount: 0 };
    if (hit.pages.length < PAGES_PER_HIT) hit.pages.push({ page: page.page, snippet: parseSnippet(page.snippet) });
    hit.pageCount++;
    hits.set(row.id, hit);
  }
  const titleTerms = terms.map((term) => corrected.find((c) => c.term === term)?.word ?? term);
  for (const row of rows) {
    const title = foldForSearch(row.title);
    if (!isListed(row) || !titleTerms.every((term) => title.includes(term))) continue;
    hits.set(row.id, { ...(hits.get(row.id) ?? { documentId: row.id, pages: [], pageCount: 0 }), titleMatch: true });
  }
  // A match in the title first; the sort is stable, so each part keeps its page rank order.
  const ordered = [...hits.values()].sort((a, b) => Number(b.titleMatch) - Number(a.titleMatch));
  const waiting = rows.filter((row) => indexable(row) && versions.get(row.id) !== row.sha256);
  const tree = waiting.length > 0 ? await loadTree(store) : null;
  return {
    kind: "ok",
    hits: ordered.slice(0, MAX_HITS),
    more: Math.max(0, ordered.length - MAX_HITS),
    complete: pages.length < MAX_PAGES,
    corrected,
    unindexed: tree ? waiting.filter((row) => documentPath(tree, row.id) !== null).length : 0,
  };
}

/** Shown in the Unterlagen: not gone from ILIAS without a file on the device. */
const isListed = (row: DocumentRow) => row.removedAt === null || hasFile(row);
const indexable = (row: DocumentRow) => hasFile(row) && row.extension === "pdf";

export interface UpdateSearchIndexDeps {
  store: DocumentStore;
  index: SearchIndex;
  pageTexts: PageTexts;
  clock: Clock;
  /** Milliseconds this call may read PDFs for; what is left waits for the next call. */
  budgetMs: number;
  /** The PDFs read since the app started, by document id; the caller keeps it from call to call. */
  tried: Set<string>;
}

/**
 * Brings the index in line with the files on the device: drops documents that are gone or replaced, then reads the text of
 * downloaded PDFs it doesn't have yet, newest downloads first. Returns how many of those are still waiting.
 *
 * Callers repeat this until none is, so only what a later call can read counts. A PDF without a path doesn't: its folders form a
 * circle, or the row of its folder or course is missing. Once a listing puts that right, it is read. Nor does a PDF that gave no
 * text before. That may have been a crash, the reader's time limit or a file still in iCloud, so it is read once more per start,
 * in the time the new ones leave.
 */
export async function updateSearchIndex(deps: UpdateSearchIndexDeps): Promise<{ indexed: number; pending: number }> {
  const deadline = deps.clock.now() + deps.budgetMs;
  const [tree, versions, withoutText] = await Promise.all([
    loadTree(deps.store),
    deps.index.versions(),
    deps.index.withoutText(),
  ]);
  const wanted = [...tree.documents.values()].filter(indexable);
  const current = new Map(wanted.map((row) => [row.id, row.sha256]));
  for (const [id, sha] of versions) if (current.get(id) !== sha) await deps.index.remove(id);
  const readable = wanted
    .flatMap((row) => {
      const path = documentPath(tree, row.id);
      return path === null || row.sha256 === null ? [] : [{ ...row, path, sha256: row.sha256 }];
    })
    .sort((a, b) => (b.downloadedAt ?? 0) - (a.downloadedAt ?? 0));
  const isNew = (row: DocumentRow) => versions.get(row.id) !== row.sha256;
  const fresh = readable.filter(isNew);
  const again = readable.filter((row) => !isNew(row) && withoutText.has(row.id) && !deps.tried.has(row.id));
  let indexed = 0;
  for (const row of [...fresh, ...again]) {
    if (deps.clock.now() >= deadline) break;
    deps.tried.add(row.id);
    const texts = await deps.pageTexts(row.path).catch(() => "unavailable" as const);
    await deps.index.put(row.id, row.sha256, texts === "unavailable" ? [] : texts);
    indexed++;
  }
  return { indexed, pending: Math.max(0, fresh.length - indexed) };
}
