/**
 * The app builds the card pack (docs/connector.md): every flashcard's text and stats in core's segments (`buildAgentCards`), an
 * index that says which segment holds what, all sealed under K in the text pack's layout. Values that change with the day (due,
 * recall) are worked out when an assistant asks, so the pack changes only when the student learns or edits. Past the cap whole
 * decks are left out, the least important first, and the index names them: an assistant is told, never shown half a deck as whole.
 */
import { buildAgentCards, type AgentCardsBuilt, type AgentCardsInput, type DeckId } from "@studium-autopilot/core";
import { concatBytes } from "../bytes";
import type { SealPlatform } from "../snapshotBlob";
import {
  MAX_SEALED_DIRECTORY_BYTES,
  PACK_ID_BYTES,
  sealPieceText,
  TEXT_HEADER_BYTES,
  writeHeader,
} from "../text/textBlob";
import { MAX_CARD_PACK_BYTES } from "./cardPackCaps";

export interface BuiltCardPack {
  bytes: Uint8Array;
  /** Decks in the pack with their cards, and those left out for the cap. */
  decks: number;
  left: number;
}

export interface CardPackOptions {
  /** When the app built it (ms). */
  built: number;
  /** Every deck, the one to keep longest first; asked only when not all fit. */
  keep: () => readonly DeckId[];
  maxBytes?: number;
}

/** The pack's directory: the index beside each sealed segment's length, which gives its place in the pack. */
const directoryText = (built: number, sizes: readonly number[], index: string) =>
  `{"v":1,"built":${built},"sizes":${JSON.stringify(sizes)},"index":${index}}`;

/** The decks to leave out so the rest seal to at most `room`: from the end of `keep`, by what each deck's segments took. */
function decksOver(built: AgentCardsBuilt, sizes: readonly number[], keep: readonly DeckId[], room: number) {
  const bytes = new Map<DeckId, number>();
  built.segments.forEach(({ deck }, i) => bytes.set(deck, (bytes.get(deck) ?? 0) + (sizes[i] as number)));
  const left = new Set<DeckId>();
  let used = 0;
  // A deck that doesn't fit makes no room for itself by dropping a more important one, but a smaller one after it may still fit.
  for (const deck of keep) {
    const size = bytes.get(deck) ?? 0;
    if (used + size > room) left.add(deck);
    else used += size;
  }
  return left;
}

/** The pack under K, at most `maxBytes`; null when even its index doesn't fit (thousands of decks). */
export async function buildCardPack(
  platform: SealPlatform,
  key: Uint8Array,
  linkId: string,
  cards: Omit<AgentCardsInput, "leaveOut">,
  options: CardPackOptions,
): Promise<BuiltCardPack | null> {
  const maxBytes = Math.min(options.maxBytes ?? MAX_CARD_PACK_BYTES, MAX_CARD_PACK_BYTES);
  const packId = platform.crypto.randomBytes(PACK_ID_BYTES);
  const seal = async (leaveOut: ReadonlySet<DeckId>) => {
    const built = buildAgentCards({ ...cards, leaveOut });
    const segments: Uint8Array[] = [];
    for (const [i, segment] of built.segments.entries())
      segments.push(await sealPieceText(platform, key, linkId, packId, `cards:${i}`, segment.json));
    const sizes = segments.map((segment) => segment.length);
    const directory = await sealPieceText(
      platform,
      key,
      linkId,
      packId,
      "cards",
      directoryText(options.built, sizes, built.index),
    );
    const total = TEXT_HEADER_BYTES + directory.length + sizes.reduce((sum, size) => sum + size, 0);
    return { built, segments, sizes, directory, total };
  };
  let left: ReadonlySet<DeckId> = new Set();
  let pack = await seal(left);
  if (pack.total > maxBytes) {
    left = decksOver(pack.built, pack.sizes, options.keep(), maxBytes - TEXT_HEADER_BYTES - pack.directory.length);
    pack = await seal(left);
  }
  if (pack.total > maxBytes || pack.directory.length > MAX_SEALED_DIRECTORY_BYTES) return null;
  return {
    bytes: concatBytes(writeHeader(packId, pack.directory.length), pack.directory, ...pack.segments),
    decks: cards.decks.length - left.size,
    left: left.size,
  };
}
