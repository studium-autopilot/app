/**
 * The app builds the text pack (docs/connector.md › Document text › The pack): its documents' page text in parts, the word index in
 * shards, the directory, all sealed under K, within `MAX_TEXT_PACK_BYTES`. Documents come in the app's order (newest first); what
 * doesn't fit is left out from the end, so the newest stay. Parts are sealed once per document and keep their number whatever is
 * left out after them; only the index and the directory are built again.
 */
import { concatBytes } from "../bytes";
import type { SealPlatform } from "../snapshotBlob";
import {
  MAX_SEALED_DIRECTORY_BYTES,
  MAX_SEALED_PART_BYTES,
  MAX_SEALED_SHARD_BYTES,
  MAX_TEXT_PACK_BYTES,
  PACK_ID_BYTES,
  sealPiece,
  TEXT_HEADER_BYTES,
  writeHeader,
  type PieceName,
} from "./textBlob";
import {
  directoryJson,
  MAX_DOCUMENTS,
  MAX_PAGES,
  type DirectoryDocument,
  type DirectoryShard,
  type TextDirectory,
} from "./textDirectory";
import { documentWords, indexEntries, shardRuns, shardText, type ShardEntry } from "./textIndex";

/** A document as the app hands it over: its page texts and what the directory names. */
export interface TextSource {
  id: string;
  module: string | null;
  title: string;
  path: string;
  changed: string | null;
  pages: readonly string[];
}

export interface BuiltTextPack {
  bytes: Uint8Array;
  /** Documents in the pack, and those left out for the cap (the oldest). */
  documents: number;
  left: number;
}

/** A page's text past this is cut: a page of a dense paper has about 5,000 characters. */
export const MAX_PAGE_CHARS = 12_000;
/** About 3 : 1 under gzip, so a part seals to about 10 KB: about what one answer of `read_document` holds. */
const PART_PLAIN_TARGET = 28_000;
/** Rounds of fitting the documents to the cap; each builds the index again, about a second for a semester on a phone. */
const MAX_ROUNDS = 5;
/** What a pack takes for what its parts take, about: the index and the directory add a third. */
const INDEX_SHARE = 1.35;

interface Sealed {
  bytes: Uint8Array;
  from: number;
  to: number;
}

interface Prepared {
  source: TextSource;
  parts: Sealed[];
  words: Map<string, number[]>;
  bytes: number;
}

type Seal = (piece: PieceName, value: unknown) => Promise<Uint8Array>;

/** Runs of pages of about `PART_PLAIN_TARGET` characters. */
function pageRuns(pages: readonly string[]): [number, number][] {
  const runs: [number, number][] = [];
  let start = 0;
  let size = 0;
  pages.forEach((text, index) => {
    if (index > start && size + text.length > PART_PLAIN_TARGET) {
      runs.push([start, index - 1]);
      start = index;
      size = 0;
    }
    size += text.length + 4;
  });
  if (pages.length > 0) runs.push([start, pages.length - 1]);
  return runs;
}

/**
 * A run of pages sealed as the pack's next part, split in halves until each fits (a single page cut until it does). Parts are
 * numbered in the pack's order, which the reader counts from the directory; a seal that didn't fit takes no number.
 */
async function sealRun(
  seal: Seal,
  pages: string[],
  from: number,
  to: number,
  counter: { parts: number },
): Promise<Sealed[]> {
  const bytes = await seal(`part:${counter.parts}`, pages.slice(from, to + 1));
  if (bytes.length <= MAX_SEALED_PART_BYTES) {
    counter.parts++;
    return [{ bytes, from: from + 1, to: to + 1 }];
  }
  if (from === to) {
    pages[from] = (pages[from] as string).slice(0, Math.floor((pages[from] as string).length / 2));
    return sealRun(seal, pages, from, to, counter);
  }
  const middle = (from + to) >> 1;
  return [
    ...(await sealRun(seal, pages, from, middle, counter)),
    ...(await sealRun(seal, pages, middle + 1, to, counter)),
  ];
}

/** Shards of the index, each run split in halves until it fits. */
async function sealShards(seal: Seal, entries: readonly ShardEntry[]): Promise<{ first: string; bytes: Uint8Array }[]> {
  const shards: { first: string; bytes: Uint8Array }[] = [];
  const sealRunOf = async (run: ShardEntry[]): Promise<void> => {
    const bytes = await seal(`shard:${shards.length}`, shardText(run));
    if (bytes.length <= MAX_SEALED_SHARD_BYTES || run.length === 1) {
      // A single word whose pages don't fit keeps its first ones.
      if (bytes.length > MAX_SEALED_SHARD_BYTES) {
        const [word, postings] = run[0] as ShardEntry;
        return sealRunOf([[word, postings.slice(0, Math.max(1, postings.length >> 1))]]);
      }
      shards.push({ first: shards.length === 0 ? "" : (run[0] as ShardEntry)[0], bytes });
      return;
    }
    const middle = run.length >> 1;
    await sealRunOf(run.slice(0, middle));
    await sealRunOf(run.slice(middle));
  };
  for (const run of shardRuns(entries)) await sealRunOf(run);
  return shards;
}

/** The pack of the first `count` prepared documents: index, directory, layout. */
async function assemble(
  seal: Seal,
  packId: Uint8Array,
  prepared: readonly Prepared[],
  count: number,
  total: number,
  built: number,
): Promise<Uint8Array> {
  const chosen = prepared.slice(0, count);
  const pages = chosen.reduce((sum, document) => sum + document.source.pages.length, 0);
  const { entries, common } = indexEntries(
    chosen.map((document) => document.words),
    pages,
  );
  const shards = await sealShards(seal, entries);
  let at = 0;
  const place = (length: number) => {
    const start = at;
    at += length;
    return start;
  };
  const documents: DirectoryDocument[] = chosen.map(({ source, parts }) => ({
    id: source.id,
    module: source.module,
    title: source.title,
    path: source.path,
    changed: source.changed,
    pages: source.pages.length,
    parts: parts.map((part) => ({
      from: part.from,
      to: part.to,
      at: place(part.bytes.length),
      length: part.bytes.length,
    })),
  }));
  const shardPlaces: DirectoryShard[] = shards.map((shard) => ({
    first: shard.first,
    at: place(shard.bytes.length),
    length: shard.bytes.length,
  }));
  const directory: TextDirectory = { v: 1, built, documents, shards: shardPlaces, common, left: total - count };
  const sealed = await seal("directory", directoryJson(directory));
  return concatBytes(
    writeHeader(packId, sealed.length),
    sealed,
    ...chosen.flatMap((document) => document.parts.map((part) => part.bytes)),
    ...shards.map((shard) => shard.bytes),
  );
}

/**
 * The pack of `sources` (newest first) under K, at most `maxBytes`; null when not even the first document fits; empty without any
 * text. Documents without any text are left out and not counted.
 */
export async function buildTextPack(
  platform: SealPlatform,
  key: Uint8Array,
  linkId: string,
  sources: readonly TextSource[],
  options: { built: number; maxBytes?: number },
): Promise<BuiltTextPack | null> {
  const maxBytes = Math.min(options.maxBytes ?? MAX_TEXT_PACK_BYTES, MAX_TEXT_PACK_BYTES);
  const packId = platform.crypto.randomBytes(PACK_ID_BYTES);
  const seal: Seal = (piece, value) => sealPiece(platform, key, linkId, packId, piece, value);
  const withText = sources.filter((source) => source.pages.some((page) => page.trim() !== "")).slice(0, MAX_DOCUMENTS);
  const prepared: Prepared[] = [];
  const counter = { parts: 0 };
  let partBytes = TEXT_HEADER_BYTES;
  for (const source of withText) {
    // Parts take most of the pack; past the cap more documents can't help.
    if (partBytes > maxBytes) break;
    const pages = source.pages.slice(0, MAX_PAGES).map((page) => page.slice(0, MAX_PAGE_CHARS));
    const parts: Sealed[] = [];
    for (const [from, to] of pageRuns(pages)) parts.push(...(await sealRun(seal, pages, from, to, counter)));
    const bytes = parts.reduce((sum, part) => sum + part.bytes.length, 0);
    partBytes += bytes;
    prepared.push({ source: { ...source, pages }, parts, words: documentWords(pages), bytes });
  }
  // No text at all (nothing downloaded yet, or only scans): an empty pack, so the assistant is told there is none.
  if (prepared.length === 0)
    return { bytes: await assemble(seal, packId, prepared, 0, 0, options.built), documents: 0, left: 0 };
  // The most documents known to fit (with their pack), and the fewest known not to.
  let best: BuiltTextPack | null = null;
  let tooMany = prepared.length + 1;
  // A first guess: the index and directory take about a third of what the parts take.
  let count = 0;
  for (
    let parts = TEXT_HEADER_BYTES;
    count < prepared.length && (parts + (prepared[count] as Prepared).bytes) * INDEX_SHARE <= maxBytes;
    count++
  )
    parts += (prepared[count] as Prepared).bytes;
  count = Math.max(count, Math.min(1, prepared.length));
  for (let round = 0; round < MAX_ROUNDS && count > (best?.documents ?? 0) && count < tooMany; round++) {
    const bytes = await assemble(seal, packId, prepared, count, withText.length, options.built);
    const directoryLength = new DataView(bytes.buffer, bytes.byteOffset).getUint32(1 + PACK_ID_BYTES);
    if (bytes.length <= maxBytes && directoryLength <= MAX_SEALED_DIRECTORY_BYTES) {
      best = { bytes, documents: count, left: withText.length - count };
      // Try halfway towards the fewest that didn't fit.
      count = Math.floor((count + tooMany) / 2);
      continue;
    }
    tooMany = count;
    // Leave out from the end about what is too much: each document's parts with its share of the index and directory.
    const parts = prepared.slice(0, count).reduce((sum, document) => sum + document.bytes, 0);
    const over = (bytes.length - maxBytes) * 1.05;
    let dropped = 0;
    let next = count;
    while (next > 1 && dropped < over)
      dropped += ((prepared[--next] as Prepared).bytes * bytes.length) / Math.max(parts, 1);
    if (directoryLength > MAX_SEALED_DIRECTORY_BYTES)
      next = Math.min(next, Math.floor((count * MAX_SEALED_DIRECTORY_BYTES) / directoryLength / 1.05));
    count = Math.max(Math.min(next, count - 1), (best?.documents ?? 0) + 1);
  }
  return best;
}
