/**
 * The server's side of the card pack: the index from the object's first bytes, then only the segments a question can need, read in
 * runs of neighbours (one of R2's reads each) and opened under K. A segment that doesn't open, or an object replaced between two
 * reads (the app uploaded a new pack), makes the call `unreadable`, never a guess.
 */
import {
  foldForSearch,
  noteIdsInSegment,
  parseAgentCardsSegment,
  readAgentCardsIndex,
  type AgentCard,
  type AgentCardsIndex,
} from "@studium-autopilot/core";
import { base64url } from "../bytes";
import type { Platform } from "../crypto";
import type { StoredText } from "../text/readTextPack";
import { openPiece, openPieceText, readHeader, TEXT_HEADER_BYTES } from "../text/textBlob";

export interface OpenCardPack {
  index: AgentCardsIndex;
  /** When the app built it and when it arrived here (ms). */
  built: number;
  uploaded: number;
  /** Names this pack among the link's, for a cursor that must not go on in another one. */
  mark: string;
  /**
   * The cards of these segments (ascending), each note's side by side; null when one can't be read. With `words` (folded, as
   * `foldForSearch`), a segment that lacks one of them gives none, which saves most of what its cards cost to read and compare.
   */
  segments(numbers: readonly number[], words?: readonly string[]): Promise<AgentCard[][] | null>;
  /** The ids of the notes in these segments, without reading their cards; null when one can't be read. */
  noteIds(numbers: readonly number[]): Promise<string[] | null>;
}

const isSize = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;

/** Whether a segment's JSON can hold every word: its parts without what JSON escapes (a quote, a backslash, a control character). */
function mayHold(json: string, words: readonly string[]): boolean {
  const parts = words.flatMap((word) => word.split(/["\\\p{Cc}]+/u)).filter(Boolean);
  if (!parts.length) return true;
  const text = foldForSearch(json);
  return parts.every((part) => text.includes(part));
}

/** Runs of neighbouring numbers: `[2,3,4,7]` → `[[2,3,4],[7]]`. */
function runsOf(numbers: readonly number[]): number[][] {
  const runs: number[][] = [];
  for (const number of numbers) {
    const last = runs.at(-1);
    if (last && last.at(-1) === number - 1) last.push(number);
    else runs.push([number]);
  }
  return runs;
}

export async function openCardPack(
  platform: Platform,
  key: Uint8Array,
  linkId: string,
  stored: StoredText,
): Promise<OpenCardPack | null> {
  const header = readHeader(stored.head);
  if (header === null || TEXT_HEADER_BYTES + header.directoryLength > stored.head.length) return null;
  const { packId } = header;
  const base = TEXT_HEADER_BYTES + header.directoryLength;
  const directory = await openPiece(
    platform,
    key,
    linkId,
    packId,
    "cards",
    stored.head.subarray(TEXT_HEADER_BYTES, base),
  );
  if (directory.kind !== "ok" || typeof directory.value !== "object" || directory.value === null) return null;
  const { v, built, sizes, index: raw } = directory.value as Record<string, unknown>;
  if (v !== 1 || typeof built !== "number" || !Array.isArray(sizes) || !sizes.every(isSize)) return null;
  const read = readAgentCardsIndex(raw);
  if (!read.ok || read.value.segments.length !== sizes.length) return null;
  const index = read.value;
  const lengths: readonly number[] = sizes;
  const places: number[] = [];
  let at = base;
  for (const size of lengths) {
    places.push(at);
    at += size;
  }
  if (at !== stored.size) return null;

  /** `take` of each segment's JSON and the deck the index says it belongs to; a null from it makes the whole null. */
  async function each<T>(
    numbers: readonly number[],
    take: (json: string, deck: string) => T | null,
  ): Promise<T[] | null> {
    const out: T[] = [];
    for (const run of runsOf(numbers)) {
      const from = places[run[0] as number] as number;
      const length = run.reduce((sum, number) => sum + (lengths[number] as number), 0);
      const bytes = await stored.read(from, length);
      if (bytes === null || bytes.length !== length) return null;
      for (const number of run) {
        const start = (places[number] as number) - from;
        const piece = bytes.subarray(start, start + (lengths[number] as number));
        const opened = await openPieceText(platform, key, linkId, packId, `cards:${number}`, piece);
        const deck = index.decks[(index.segments[number] as { deck: number }).deck];
        const value = opened.kind === "ok" && deck ? take(opened.json, deck.id) : null;
        if (value === null) return null;
        out.push(value);
      }
    }
    return out;
  }

  return {
    index,
    built,
    uploaded: stored.uploaded,
    mark: base64url(packId).slice(0, 8),
    segments: (numbers, words = []) =>
      each(numbers, (json, deck) => {
        if (!mayHold(json, words)) return [];
        const segment = parseAgentCardsSegment(json);
        // A segment of another deck than the index says would answer with a stranger deck's cards.
        return segment.ok && segment.value.deck === deck ? [...segment.value.cards] : null;
      }),
    noteIds: async (numbers) => (await each(numbers, noteIdsInSegment))?.flat() ?? null,
  };
}
