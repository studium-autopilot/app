/**
 * The server's side of the text pack (docs/connector.md › Document text): the directory from the object's first bytes, then only
 * the shards a search needs or the parts a read needs, each a range of the stored object and opened under K. A piece that doesn't
 * open, or an object replaced between two reads (the app uploaded a new pack), makes the call `unreadable`, never a guess.
 */
import { foldForSearch } from "@studium-autopilot/core";
import type { Platform } from "../crypto";
import { MAX_SEALED_DIRECTORY_BYTES, openPiece, readHeader, TEXT_HEADER_BYTES, type PieceName } from "./textBlob";
import { readDirectory, type DirectoryDocument, type Place, type TextDirectory } from "./textDirectory";
import {
  matchTerm,
  MAX_QUERY_TERMS,
  MAX_SHARDS_OPENED,
  planTerm,
  shardLines,
  wordsOf,
  type TermPlan,
} from "./textIndex";

/** The pack as a store holds it: its size, its first bytes, and later ranges of the same version (null once it changed). */
export interface StoredText {
  size: number;
  /** When it was uploaded (ms). */
  uploaded: number;
  /** The first `TEXT_HEADER_BYTES + MAX_SEALED_DIRECTORY_BYTES` bytes, or all of a shorter pack. */
  head: Uint8Array;
  read(at: number, length: number): Promise<Uint8Array | null>;
}

/** How much of the pack a store reads first: the header and the largest directory. */
export const TEXT_HEAD_BYTES = TEXT_HEADER_BYTES + MAX_SEALED_DIRECTORY_BYTES;

export interface SearchHit {
  document: DirectoryDocument;
  /** The pages with the most query words with the title's and folder path's first, then in order; none when only those matched. */
  pages: number[];
  /** How many of the query's words its best page and its title and folder path have together (the title's alone without a page). */
  matched: number;
  /** Its title or folder path has a query word. */
  inTitle: boolean;
}

export interface SearchFound {
  kind: "ok";
  hits: SearchHit[];
  /** The words looked up, and whether as the start of words. */
  terms: TermPlan[];
  /** The looked-up words no page, title or folder path of the pack has, whatever the module. */
  unmatched: TermPlan[];
  /** Words left out: too common to say anything, too short, or past what one search opens. */
  ignored: { common: string[]; short: string[]; more: string[] };
}

export interface PagesRead {
  kind: "ok";
  document: DirectoryDocument;
  pages: { page: number; text: string }[];
  /** The next page to ask for, null after the last. */
  next: number | null;
}

export interface OpenTextPack {
  directory: TextDirectory;
  uploaded: number;
  search(query: string, module: string | null): Promise<SearchFound | { kind: "unreadable" }>;
  /** Pages from `from` until about `maxChars` of text, opening at most two parts. */
  pages(document: DirectoryDocument, from: number, maxChars: number): Promise<PagesRead | { kind: "unreadable" }>;
}

const MAX_PARTS_READ = 2;

/** A file's extension, which has a letter: every PDF's path ends in `.pdf`, which says nothing ("Blatt 26.07.2024" keeps its year). */
const EXTENSION = /\.(?=[A-Za-z0-9]*[A-Za-z])[A-Za-z0-9]{1,10}$/;

/** A document's title and folder path as a search reads them: without the file's extension, also where the title carries it. */
function titleText(document: DirectoryDocument): string {
  const extension = EXTENSION.exec(document.path)?.[0] ?? "";
  const title =
    extension !== "" && document.title.toLowerCase().endsWith(extension.toLowerCase())
      ? document.title.slice(0, -extension.length)
      : document.title;
  return `${title} ${document.path.slice(0, document.path.length - extension.length)}`;
}

function bitCount(mask: number): number {
  let count = 0;
  for (let rest = mask; rest !== 0; rest &= rest - 1) count++;
  return count;
}

export async function openTextPack(
  platform: Platform,
  key: Uint8Array,
  linkId: string,
  stored: StoredText,
): Promise<OpenTextPack | null> {
  const header = readHeader(stored.head);
  if (header === null || TEXT_HEADER_BYTES + header.directoryLength > stored.head.length) return null;
  const base = TEXT_HEADER_BYTES + header.directoryLength;
  const opened = await openPiece(
    platform,
    key,
    linkId,
    header.packId,
    "directory",
    stored.head.subarray(TEXT_HEADER_BYTES, base),
  );
  const directory = opened.kind === "ok" ? readDirectory(opened.value, stored.size - base) : null;
  if (directory === null) return null;

  const open = async (piece: PieceName, place: Place): Promise<unknown> => {
    const bytes = await stored.read(base + place.at, place.length);
    if (bytes === null || bytes.length !== place.length) return null;
    const result = await openPiece(platform, key, linkId, header.packId, piece, bytes);
    return result.kind === "ok" ? result.value : null;
  };
  const partNumbers = new Map<DirectoryDocument, number>();
  let parts = 0;
  for (const document of directory.documents) {
    partNumbers.set(document, parts);
    parts += document.parts.length;
  }

  return {
    directory,
    uploaded: stored.uploaded,
    async search(query, module) {
      const words = wordsOf(query);
      const common = new Set(directory.common);
      const indexed = new Set(words);
      const short = [...new Set(foldForSearch(query).split(/[^\p{L}\p{N}]+/u))].filter(
        (word) => word !== "" && !indexed.has(word),
      );
      const ignored = { common: words.filter((word) => common.has(word)), short, more: [] as string[] };
      const plans: TermPlan[] = [];
      const shards = new Set<number>();
      for (const word of words.filter((term) => !common.has(term))) {
        const plan = planTerm(directory.shards, word);
        const extra = plan.shards.filter((shard) => !shards.has(shard));
        if (plans.length >= MAX_QUERY_TERMS || shards.size + extra.length > MAX_SHARDS_OPENED) {
          ignored.more.push(word);
          continue;
        }
        for (const shard of extra) shards.add(shard);
        plans.push(plan);
      }
      const entries = new Map<number, unknown>();
      for (const shard of shards) {
        const value = await open(`shard:${shard}`, directory.shards[shard] as Place);
        if (value === null) return { kind: "unreadable" };
        entries.set(shard, value);
      }
      // Per document index: which of the words (a bit each) each page has, and which its title and folder path have. Students
      // name a sheet by its title, which is often on none of its pages, and a document counts the words its title and a page have
      // together (docs/connector.md › Search).
      const masks = new Map<number, Map<number, number>>();
      const titleWords = directory.documents.map((document) => wordsOf(titleText(document)));
      const titleMasks = titleWords.map(() => 0);
      const unmatched: TermPlan[] = [];
      plans.forEach((plan, bit) => {
        const { pages } = matchTerm(
          plan,
          plan.shards.flatMap((shard) => shardLines(entries.get(shard))),
        );
        let inTitles = false;
        titleWords.forEach((words, index) => {
          if (!words.some((word) => (plan.prefix ? word.startsWith(plan.term) : word === plan.term))) return;
          titleMasks[index] = (titleMasks[index] as number) | (1 << bit);
          inTitles = true;
        });
        if (pages.size === 0 && !inTitles) unmatched.push(plan);
        for (const [document, onPages] of pages) {
          const pageMasks = masks.get(document) ?? new Map<number, number>();
          for (const page of onPages) pageMasks.set(page, (pageMasks.get(page) ?? 0) | (1 << bit));
          masks.set(document, pageMasks);
        }
      });
      const hits: SearchHit[] = [];
      directory.documents.forEach((document, index) => {
        if (module !== null && document.module !== module) return;
        const title = titleMasks[index] as number;
        // A page with more words beside the title's first, then with more of its own, then in order.
        const ranked = [...(masks.get(index) ?? [])]
          .filter(([page]) => page >= 1 && page <= document.pages)
          .map(([page, mask]) => ({ page, matched: bitCount(mask | title), own: bitCount(mask) }))
          .sort((a, b) => b.matched - a.matched || b.own - a.own || a.page - b.page);
        if (ranked.length === 0 && title === 0) return;
        hits.push({
          document,
          pages: ranked.map(({ page }) => page),
          matched: ranked[0]?.matched ?? bitCount(title),
          inTitle: title !== 0,
        });
      });
      // Stable: ties keep the pack's order.
      hits.sort((a, b) => b.matched - a.matched);
      return { kind: "ok", hits, terms: plans, unmatched, ignored };
    },
    async pages(document, from, maxChars) {
      const first = partNumbers.get(document);
      if (first === undefined) return { kind: "unreadable" };
      const out: { page: number; text: string }[] = [];
      let chars = 0;
      let next: number | null = from <= document.pages ? from : null;
      let opened = 0;
      for (const [index, part] of document.parts.entries()) {
        if (next === null || part.to < next) continue;
        if (opened >= MAX_PARTS_READ) break;
        const value = await open(`part:${first + index}`, part);
        if (!Array.isArray(value)) return { kind: "unreadable" };
        opened++;
        for (let page = Math.max(next, part.from); page <= part.to; page++) {
          const text = value[page - part.from];
          const line = typeof text === "string" ? text : "";
          if (out.length > 0 && chars + line.length > maxChars) return { kind: "ok", document, pages: out, next: page };
          out.push({ page, text: line.slice(0, maxChars) });
          chars += line.length;
          next = page + 1 <= document.pages ? page + 1 : null;
        }
      }
      return { kind: "ok", document, pages: out, next };
    },
  };
}
