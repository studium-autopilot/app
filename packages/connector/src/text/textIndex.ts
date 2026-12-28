/**
 * The text pack's word index (docs/connector.md): every word of the pages, folded as the app's own search
 * folds it (lower case, no diacritics: `foldForSearch`), with the pages it is on, sorted and cut into shards by word. A search
 * opens only the shards its words fall in, so the Worker never inflates a semester's text for one query. A query word matches
 * every word it begins ("lagrange" finds "lagrangefunktion"), which serves German compounds from the front.
 */
import { foldForSearch } from "@studium-autopilot/core";
import type { DirectoryShard } from "./textDirectory";

/** A word's postings: `[document index, [pages]]`, documents and pages ascending. */
export type Postings = [number, number[]][];
/** One word of the index with its postings. */
export type ShardEntry = [string, Postings];

export const MIN_WORD = 2;
export const MAX_WORD = 40;
/** A word on more pages than this share (and at least `COMMON_MIN_PAGES`) says nothing: the index leaves it out. */
const COMMON_SHARE = 0.4;
const COMMON_MIN_PAGES = 50;
const MAX_COMMON = 500;
/** About 3 : 1 under gzip, so a shard seals to about 8 KB: a search inflates a few of them within the Worker's CPU. */
export const SHARD_PLAIN_TARGET = 24_000;

const SPLIT = /[^\p{L}\p{N}]+/u;
const LETTER = /\p{L}/u;

/** A word worth indexing: 2 to 40 characters with a letter, or a number of four digits or more (years, codes). */
const indexable = (word: string) =>
  word.length >= MIN_WORD && word.length <= MAX_WORD && (LETTER.test(word) || word.length >= 4);

/** The distinct folded words of a text, as the index keeps them and a query is read. */
export function wordsOf(text: string): string[] {
  return [...new Set(foldForSearch(text).split(SPLIT).filter(indexable))];
}

/** One document's words with the pages each is on (from 1). */
export function documentWords(pages: readonly string[]): Map<string, number[]> {
  const words = new Map<string, number[]>();
  pages.forEach((text, index) => {
    for (const word of wordsOf(text)) {
      const list = words.get(word);
      if (list) list.push(index + 1);
      else words.set(word, [index + 1]);
    }
  });
  return words;
}

const byWord = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** The index of the first `documents` (their words from `documentWords`): its entries sorted by word, and the common words left out. */
export function indexEntries(
  documents: readonly Map<string, number[]>[],
  totalPages: number,
): { entries: ShardEntry[]; common: string[] } {
  const postings = new Map<string, Postings>();
  const counts = new Map<string, number>();
  documents.forEach((words, index) => {
    for (const [word, pages] of words) {
      const list = postings.get(word);
      if (list) list.push([index, pages]);
      else postings.set(word, [[index, pages]]);
      counts.set(word, (counts.get(word) ?? 0) + pages.length);
    }
  });
  const limit = Math.max(COMMON_MIN_PAGES, totalPages * COMMON_SHARE);
  const common = [...counts]
    .filter(([, count]) => count > limit)
    .sort((a, b) => b[1] - a[1])
    .map(([word]) => word);
  for (const word of common) postings.delete(word);
  const entries = [...postings].sort((a, b) => byWord(a[0], b[0])) as ShardEntry[];
  return { entries, common: common.slice(0, MAX_COMMON).sort(byWord) };
}

/**
 * A shard as sealed: one line per word, sorted, `word<TAB>document:page,page;document:page`, so a search finds the lines that match
 * (`matchTerm`) and parses only their postings.
 */
export function shardText(run: readonly ShardEntry[]): string {
  return run
    .map(
      ([word, postings]) =>
        `${word}\t${postings.map(([document, pages]) => `${document}:${pages.join(",")}`).join(";")}`,
    )
    .join("\n");
}

/** The entries cut into runs of about `target` characters as shard text, in word order. */
export function shardRuns(entries: readonly ShardEntry[], target = SHARD_PLAIN_TARGET): ShardEntry[][] {
  const runs: ShardEntry[][] = [];
  let run: ShardEntry[] = [];
  let size = 0;
  for (const entry of entries) {
    const length = shardText([entry]).length + 1;
    if (run.length > 0 && size + length > target) {
      runs.push(run);
      run = [];
      size = 0;
    }
    run.push(entry);
    size += length;
  }
  if (run.length > 0) runs.push(run);
  return runs;
}

/** At most this many words of a query are looked up, and at most this many shards opened for them. */
export const MAX_QUERY_TERMS = 6;
export const MAX_SHARDS_OPENED = 6;
/** A word that begins more than this many shards' words is matched whole only. */
const MAX_SHARDS_PER_PREFIX = 2;

export interface TermPlan {
  term: string;
  /** Matched as the start of words, or whole only (a prefix too short for the shards it spans). */
  prefix: boolean;
  shards: number[];
}

/** The shard a word falls in: the last whose first word isn't after it. */
function shardOf(shards: readonly DirectoryShard[], word: string): number {
  let low = 0;
  let high = shards.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if ((shards[middle] as DirectoryShard).first <= word) low = middle;
    else high = middle - 1;
  }
  return low;
}

/** Which shards each query word needs. */
export function planTerm(shards: readonly DirectoryShard[], term: string): TermPlan {
  if (shards.length === 0) return { term, prefix: true, shards: [] };
  const first = shardOf(shards, term);
  const needed = [first];
  for (
    let index = first + 1;
    index < shards.length && (shards[index] as DirectoryShard).first.startsWith(term);
    index++
  )
    needed.push(index);
  return needed.length > MAX_SHARDS_PER_PREFIX
    ? { term, prefix: false, shards: [first] }
    : { term, prefix: true, shards: needed };
}

const COLON = 58;
const COMMA = 44;
const SEMICOLON = 59;
/** Digits of a document's or page's number at most. */
const MAX_DIGITS = 6;

/**
 * Adds a line's postings (`<document>:<page>,<page>;…` from `at` to `end`) to `pages`, read character by character: a wide search
 * has thousands. From the first character that doesn't belong there on, the rest of the line is skipped.
 */
function addPostings(shard: string, at: number, end: number, pages: Map<number, Set<number>>): void {
  let set: Set<number> | null = null;
  let number = 0;
  let digits = 0;
  for (let i = at; i <= end; i++) {
    const code = i < end ? shard.charCodeAt(i) : SEMICOLON;
    if (code >= 48 && code <= 57 && digits < MAX_DIGITS) {
      number = number * 10 + code - 48;
      digits++;
      continue;
    }
    if (digits === 0) return;
    if (code === COLON && set === null) {
      set = pages.get(number) ?? new Set<number>();
      pages.set(number, set);
    } else if ((code === COMMA || code === SEMICOLON) && set !== null) {
      set.add(number);
      if (code === SEMICOLON) set = null;
    } else return;
    number = 0;
    digits = 0;
  }
}

/**
 * The pages a term is on, per document index, from its shards as sealed (anything but text has none); and the words it matched.
 * A shard's lines are sorted by word, so the matches stand together: found by one search, not by looking at each line.
 */
export function matchTerm(
  { term, prefix }: TermPlan,
  shards: readonly unknown[],
  maxWords = 64,
): { pages: Map<number, Set<number>>; words: string[] } {
  const pages = new Map<number, Set<number>>();
  const words: string[] = [];
  for (const shard of shards) {
    if (typeof shard !== "string") continue;
    let at = shard.startsWith(term) ? 0 : shard.indexOf(`\n${term}`) + 1;
    while (shard.startsWith(term, at) && words.length < maxWords) {
      const newline = shard.indexOf("\n", at);
      const end = newline < 0 ? shard.length : newline;
      const tab = shard.indexOf("\t", at);
      if (tab >= 0 && tab < end && (prefix || tab === at + term.length)) {
        words.push(shard.slice(at, tab));
        addPostings(shard, tab + 1, end, pages);
      }
      at = end + 1;
    }
  }
  return { pages, words };
}
