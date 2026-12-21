/**
 * The text pack's word index (docs/connector.md › Document text › Search): every word of the pages, folded as the app's own search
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
 * A shard as sealed: one line per word, `word<TAB>document:page,page;document:page`, so a search splits the text into lines and
 * parses the postings of the words it matches only.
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
export const MAX_QUERY_TERMS = 4;
export const MAX_SHARDS_OPENED = 4;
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

/** A shard's lines as sealed; anything but text is no lines. */
export function shardLines(value: unknown): string[] {
  return typeof value === "string" ? value.split("\n") : [];
}

const NUMBER = /^\d{1,6}$/;

/** The pages a term is on, per document index, from the lines of its shards; and the words it matched. A malformed line is skipped. */
export function matchTerm(
  plan: TermPlan,
  lines: readonly string[],
  maxWords = 64,
): { pages: Map<number, Set<number>>; words: string[] } {
  const pages = new Map<number, Set<number>>();
  const words: string[] = [];
  for (const line of lines) {
    const tab = line.indexOf("\t");
    if (tab < 0) continue;
    const word = line.slice(0, tab);
    if (plan.prefix ? !word.startsWith(plan.term) : word !== plan.term) continue;
    if (words.length >= maxWords) break;
    words.push(word);
    for (const posting of line.slice(tab + 1).split(";")) {
      const [document, list] = posting.split(":");
      if (document === undefined || list === undefined || !NUMBER.test(document)) continue;
      const set = pages.get(Number(document)) ?? new Set<number>();
      for (const page of list.split(",")) if (NUMBER.test(page)) set.add(Number(page));
      pages.set(Number(document), set);
    }
  }
  return { pages, words };
}
