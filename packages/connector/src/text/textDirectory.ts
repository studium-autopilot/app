/**
 * The text pack's directory (docs/connector.md › Document text): its documents in the app's order (newest first), each with the
 * parts that hold its pages, and the word index's shards with the first word of each. Places are counted from the end of the
 * directory (`at`), so the directory needn't know its own sealed length. The app that made it may be an attacker's own, so the
 * server reads it with `readDirectory`, which takes only what it can use safely and refuses the rest.
 */
import { isStoredModuleCode } from "@studium-autopilot/core";
import { MAX_SEALED_PART_BYTES, MAX_SEALED_SHARD_BYTES, MAX_TEXT_PACK_BYTES, PIECE_OVERHEAD } from "./textBlob";

/** A stretch of the pack after the directory: where a piece starts and how long it is. */
export interface Place {
  at: number;
  length: number;
}

export interface TextPart extends Place {
  /** First and last page it holds, counted from 1. */
  from: number;
  to: number;
}

export interface DirectoryDocument {
  /** ILIAS's id of the file, as the snapshot's documents name it. */
  id: string;
  module: string | null;
  title: string;
  /** Its place in the student's folder, without `Documents/`. */
  path: string;
  /** ILIAS's change date, `YYYY-MM-DD`. */
  changed: string | null;
  pages: number;
  parts: TextPart[];
}

export interface DirectoryShard extends Place {
  /** The first word it holds; it holds every word from it up to the next shard's first. */
  first: string;
}

export interface TextDirectory {
  v: 1;
  /** When the app built the pack (ms since the epoch). */
  built: number;
  documents: DirectoryDocument[];
  shards: DirectoryShard[];
  /** Words on so many pages that the index leaves them out; a search names them as ignored. */
  common: string[];
  /** Documents the pack left out to stay within its cap (the oldest). */
  left: number;
}

export const MAX_DOCUMENTS = 2_000;
export const MAX_PAGES = 9_999;
const MAX_SHARDS = 1_000;
const MAX_COMMON = 500;
const MAX_TITLE = 300;
const MAX_PATH = 1_000;
const MAX_ID = 100;
const MAX_WORD = 40;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The JSON the app seals: arrays of places, keys short only where they repeat a thousand times. */
export function directoryJson(directory: TextDirectory): unknown {
  return {
    v: directory.v,
    built: directory.built,
    documents: directory.documents.map((document) => ({
      id: document.id,
      module: document.module,
      title: document.title,
      path: document.path,
      changed: document.changed,
      pages: document.pages,
      parts: document.parts.map((part) => [part.from, part.to, part.at, part.length]),
    })),
    shards: directory.shards.map((shard) => [shard.first, shard.at, shard.length]),
    common: directory.common,
    left: directory.left,
  };
}

const isCount = (value: unknown, max: number): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= max;
const isText = (value: unknown, max: number): value is string => typeof value === "string" && value.length <= max;

/** A place inside a pack of `bodyBytes` after its directory, no longer than `max`. */
function placeOf(at: unknown, length: unknown, bodyBytes: number, max: number): Place | null {
  if (!isCount(at, MAX_TEXT_PACK_BYTES) || !isCount(length, max) || length <= PIECE_OVERHEAD || at + length > bodyBytes)
    return null;
  return { at, length };
}

function readPart(value: unknown, pages: number, bodyBytes: number): TextPart | null {
  if (!Array.isArray(value) || value.length !== 4) return null;
  const [from, to, at, length] = value as unknown[];
  if (!isCount(from, pages) || !isCount(to, pages) || from < 1 || to < from) return null;
  const place = placeOf(at, length, bodyBytes, MAX_SEALED_PART_BYTES);
  return place ? { from, to, ...place } : null;
}

function readDocument(value: unknown, bodyBytes: number): DirectoryDocument | null {
  if (typeof value !== "object" || value === null) return null;
  const { id, module, title, path, changed, pages, parts } = value as Record<string, unknown>;
  if (
    !isText(id, MAX_ID) ||
    id === "" ||
    !isText(title, MAX_TITLE) ||
    !isText(path, MAX_PATH) ||
    !isCount(pages, MAX_PAGES)
  )
    return null;
  if (module !== null && !isStoredModuleCode(module)) return null;
  if (changed !== null && !(typeof changed === "string" && ISO_DATE.test(changed))) return null;
  if (!Array.isArray(parts) || parts.length > pages) return null;
  const read = parts.map((part) => readPart(part, pages, bodyBytes));
  if (read.some((part) => part === null)) return null;
  return { id, module, title, path, changed, pages, parts: read as TextPart[] };
}

function readShard(value: unknown, bodyBytes: number): DirectoryShard | null {
  if (!Array.isArray(value) || value.length !== 3) return null;
  const [first, at, length] = value as unknown[];
  if (!isText(first, MAX_WORD)) return null;
  const place = placeOf(at, length, bodyBytes, MAX_SEALED_SHARD_BYTES);
  return place ? { first, ...place } : null;
}

/** The directory as the app sealed it, checked against a pack whose body (after the directory) has `bodyBytes`; null if not one. */
export function readDirectory(value: unknown, bodyBytes: number): TextDirectory | null {
  if (typeof value !== "object" || value === null) return null;
  const { v, built, documents, shards, common, left } = value as Record<string, unknown>;
  if (v !== 1 || !isCount(built, Number.MAX_SAFE_INTEGER) || !isCount(left, 1_000_000)) return null;
  if (
    !Array.isArray(documents) ||
    documents.length > MAX_DOCUMENTS ||
    !Array.isArray(shards) ||
    shards.length > MAX_SHARDS
  )
    return null;
  if (!Array.isArray(common) || common.length > MAX_COMMON || !common.every((word) => isText(word, MAX_WORD)))
    return null;
  const readDocuments = documents.map((document) => readDocument(document, bodyBytes));
  const readShards = shards.map((shard) => readShard(shard, bodyBytes));
  if (readDocuments.some((document) => document === null) || readShards.some((shard) => shard === null)) return null;
  const sorted = readShards as DirectoryShard[];
  // The search finds a word's shard by the first words, so they must rise.
  if (sorted.some((shard, index) => index > 0 && !((sorted[index - 1] as DirectoryShard).first < shard.first)))
    return null;
  return {
    v: 1,
    built,
    documents: readDocuments as DirectoryDocument[],
    shards: sorted,
    common: common as string[],
    left,
  };
}
