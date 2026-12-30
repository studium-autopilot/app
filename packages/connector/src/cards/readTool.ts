/**
 * `flashcards`: the decks, or the cards of some with their text and how well each sits, from the card pack the app uploaded
 * (`readCardPack.ts`). The index says which segments can hold a match, so a call opens few of them (CPU, and each run of
 * neighbours is one of R2's reads); `next_cursor` names where the next call goes on, in this pack only. Status, due day and recall
 * chance are worked out now (`deriveAgentCard`). Card text is cleaned as every result is; a note that lost a link or markup by it
 * says `altered`, since rewriting it from here would drop them.
 */
import {
  deriveAgentCard,
  foldForSearch,
  fromDayNumber,
  learningDay,
  toBerlin,
  truncate,
  type AgentCard,
  type AgentCardsDeck,
  type AgentCardsSegmentInfo,
  type AgentCardText,
  type DeckId,
} from "@studium-autopilot/core";
import { instant } from "../format";
import { agentName, cleanAgentText, cleanJson } from "../sanitize";
import { FIELD_TEXT } from "../text";
import { moduleFilter } from "../tools/modules";
import { fitList, MAX_RESULT_BYTES, size, toolError, type Json, type ToolOutcome } from "../tools/result";
import { A, B, compact, O, output, S } from "../tools/rows";
import { READ_ONLY, type CardsContext, type ToolDefinition } from "../tools/types";
import { CARD_ERRORS, CARD_FIELD_TEXT, CARD_NEXT, CARD_TOOL_TEXT } from "./cardText";
import type { OpenCardPack } from "./readCardPack";

/**
 * What a call opens at most, each segment up to 32 KB of JSON: the Worker's 10 ms. Six that hold none of the words take 5 ms on a
 * PC, four with cards to compare 7. Six is also what a call may read of R2 (`READS_PER_CALL`).
 */
const OPENED_PER_CALL = 6;
const WITH_CARDS_PER_CALL = 4;
/** Opened together: more at once when a filter or a search may skip most of what they hold. */
const TOGETHER = { listing: 1, filtered: 2 } as const;
/** A side longer than this is cut, so no single note is an answer of its own; the note says `altered`. */
const SIDE_CHARS = 4_000;
/** Gaps of one note listed with their numbers: hundreds would pass what an answer may hold. */
const GAPS_SHOWN = 40;
/** What the answer holds besides its cards. */
const FRAME_BYTES = 2_000;
const RATINGS = ["", "again", "hard", "good", "easy"] as const;

type Only = "all" | "due" | "new" | "hard";

const asOf = (pack: OpenCardPack) => ({
  source: "flashcards",
  built: instant(pack.built),
  uploaded: instant(pack.uploaded),
});

const deckRow = (deck: AgentCardsDeck) =>
  compact({
    deck: deck.id,
    name: deck.title,
    module: deck.module ?? undefined,
    notes: deck.notes,
    cards: deck.cards,
    new: deck.new || undefined,
    forgotten_before: deck.lapsed || undefined,
    leeches: deck.leech || undefined,
    suspended: deck.suspended || undefined,
    paused: deck.paused,
    too_long_to_show: deck.tooLarge.length || undefined,
  });

/** Every deck by its id and name, for an error that names them. */
export const listedDecks = ({ index }: OpenCardPack) =>
  [...index.decks, ...index.leftOut].map((deck) => ({ id: deck.id, name: agentName(deck.title) }));

/** Where a call goes on: the segment and the note in it, and the pack both belong to. */
interface Cursor {
  segment: number;
  note: number;
}
const cursorText = (pack: OpenCardPack, { segment, note }: Cursor) => `${segment}.${note}.${pack.mark}`;

function readCursor(text: string, pack: OpenCardPack): Cursor | "bad" | "moved" {
  const match = /^(\d{1,5})\.(\d{1,5})\.([\w-]{8})$/.exec(text.trim());
  if (!match) return "bad";
  return match[3] === pack.mark ? { segment: Number(match[1]), note: Number(match[2]) } : "moved";
}

/** Whether a segment can hold a card `only` asks for, by what the index says of it. */
function canHold(info: AgentCardsSegmentInfo, only: Only, today: number): boolean {
  if (only === "due") return info.earliestDue !== null && info.earliestDue <= today;
  if (only === "new") return info.new > 0;
  return only === "hard" ? info.lapsed > 0 || info.leech > 0 : true;
}

type Row = { card: AgentCard; now: ReturnType<typeof deriveAgentCard> };

function fits({ card, now }: Row, only: Only, today: string): boolean {
  if (only === "due")
    return now.status === "due" || (now.status === "learning" && now.due !== null && now.due <= today);
  // By its phase: a paused deck's cards all have the status `paused`.
  if (only === "new") return card.stats.phase === "new" && !card.stats.suspended;
  return only === "hard" ? card.stats.lapses > 0 || card.stats.leech : true;
}

/** How a card sits: a new one says only that. */
const cardStats = ({ card: { stats }, now }: Row) =>
  compact({
    status: now.status,
    due: now.due ?? undefined,
    recall: now.recall === null ? undefined : Math.round(now.recall * 100) / 100,
    reviews: stats.reps || undefined,
    forgotten: stats.lapses || undefined,
    again: stats.again || undefined,
    last: stats.lastReviewAt === null ? undefined : toBerlin(stats.lastReviewAt).date,
    last_rating: stats.lastRating === null ? undefined : RATINGS[stats.lastRating],
    leech: stats.leech,
  });

const sidesOf = (text: AgentCardText) =>
  text.kind === "cloze" ? { front: text.text, back: text.extra } : { front: text.front, back: text.back };
const partOf = (text: AgentCardText) =>
  text.kind === "cloze" ? { gap: text.gap } : text.kind === "reversed" ? { side: text.side ?? "forward" } : {};

/** Cut before it is cleaned, whose rules cost more on a long text. */
const sideText = (text: string) => cleanAgentText(truncate(text, SIDE_CHARS));

/** A note with its cards: one card's numbers beside its text, several cards' in a list by gap or side. */
function noteRow(rows: readonly Row[], deck: DeckId | undefined): Json {
  const first = rows[0] as Row;
  const { front, back } = sidesOf(first.card.text);
  const chapter = first.card.chapter ?? undefined;
  const shown = { front: sideText(front), back: sideText(back), chapter: chapter && sideText(chapter) };
  const { kind } = first.card.text;
  return compact({
    note: first.card.note,
    deck,
    chapter: shown.chapter,
    kind: kind === "basic" ? undefined : kind,
    front: shown.front,
    back: shown.back || undefined,
    altered: shown.front !== front || shown.back !== back || shown.chapter !== chapter,
    ...(kind === "basic"
      ? cardStats(first)
      : {
          cards: rows.slice(0, GAPS_SHOWN).map((row) => ({ ...partOf(row.card.text), ...cardStats(row) })),
          more_gaps: rows.length > GAPS_SHOWN ? rows.length - GAPS_SHOWN : undefined,
        }),
  });
}

/** The cards of one segment by note, as the app cut them. */
function byNote(cards: readonly AgentCard[]): AgentCard[][] {
  const notes: AgentCard[][] = [];
  for (const card of cards) {
    const last = notes.at(-1);
    if (last && last[0]?.note === card.note) last.push(card);
    else notes.push([card]);
  }
  return notes;
}

/** Every word is in the note's text or chapter, folded as the app's own search folds it. */
function matchesWords(card: AgentCard, words: readonly string[]): boolean {
  if (!words.length) return true;
  const { front, back } = sidesOf(card.text);
  const text = foldForSearch(`${front}\n${back}\n${card.chapter ?? ""}`);
  return words.every((word) => text.includes(word));
}

const invalid = (text: { message: string; hint: string }): ToolOutcome => ({
  ok: false,
  error: toolError("invalid_argument", text),
});

/** The decks a call is about: those named, or all, within the module filter. */
async function chosenDecks(ids: readonly string[], words: readonly string[], { pack, snapshot }: CardsContext) {
  const { decks, leftOut } = pack.index;
  const known = new Set([...decks, ...leftOut].map((deck) => deck.id));
  const unknown = ids.filter((id) => !known.has(id));
  if (unknown.length)
    return {
      ok: false as const,
      error: toolError("unknown_deck", CARD_ERRORS.unknownDecks(unknown, listedDecks(pack))),
    };
  const modules = [...decks, ...leftOut].flatMap((deck) => (deck.module === null ? [] : [deck.module]));
  const filter = await moduleFilter(words, modules, snapshot);
  if (!filter.ok) return filter;
  const { codes } = filter;
  const keep = (deck: { id: DeckId; module: string | null }) =>
    (!ids.length || ids.includes(deck.id)) && (codes === null || (deck.module !== null && codes.has(deck.module)));
  return { ok: true as const, decks: decks.filter(keep), leftOut: leftOut.filter(keep) };
}

export const flashcards: ToolDefinition = {
  name: "flashcards",
  ...CARD_TOOL_TEXT.flashcards,
  personal: true,
  cards: true,
  hints: READ_ONLY,
  params: {
    deck: { kind: "deckIds", description: CARD_FIELD_TEXT.decks },
    module: { kind: "module", description: FIELD_TEXT.module },
    query: { kind: "text", optional: true, maxBytes: 200, description: CARD_FIELD_TEXT.query },
    only: { kind: "choice", values: ["all", "due", "new", "hard"], fallback: "all", description: CARD_FIELD_TEXT.only },
    cursor: { kind: "text", optional: true, maxBytes: 40, description: CARD_FIELD_TEXT.cursor },
  },
  outputSchema: output({ as_of: O, decks: A, cards: A, left_out: A, truncated: B, next_cursor: S, next: S }, ["as_of"]),
  async run(args, context) {
    const { pack } = context;
    const { index } = pack;
    if (!index.decks.length && !index.leftOut.length)
      return { ok: false, error: toolError("not_available", CARD_ERRORS.noDecks) };
    const ids = args.deckIds("deck");
    const chosen = await chosenDecks(ids, args.modules("module"), context);
    if (!chosen.ok) return chosen;
    const only = args.choice("only") as Only;
    const words = foldForSearch(args.text("query")).split(/\s+/).filter(Boolean);
    const cursor = args.text("cursor");
    const missing = chosen.leftOut.map((deck) => ({ deck: deck.id, name: deck.title, cards: deck.cards }));
    const leftOut = missing.length ? { left_out: cleanJson(missing) } : {};
    const notes = missing.length ? [CARD_NEXT.leftOut] : [];
    if (!ids.length && !words.length && only === "all" && cursor === "") {
      const next = [CARD_NEXT.decks, ...notes].join(" ");
      const value = { as_of: asOf(pack), decks: cleanJson(chosen.decks.map(deckRow)), ...leftOut, next };
      return { ok: true, value: fitList(value, "decks", () => [CARD_NEXT.moreDecks, ...notes].join(" ")) };
    }
    const start = cursor === "" ? { segment: 0, note: 0 } : readCursor(cursor, pack);
    if (start === "bad") return invalid(CARD_ERRORS.badCursor);
    if (start === "moved") return invalid(CARD_ERRORS.movedOn);
    const found = await scan(context, chosen.decks, start, only, words);
    if (found === null) return { ok: false, error: toolError("not_available", CARD_ERRORS.unreadable) };
    const next = [
      ...(found.next ? [CARD_NEXT.more] : found.rows.length ? [] : [CARD_NEXT.none]),
      ...(found.rows.some((row) => row.altered) ? [CARD_NEXT.altered] : []),
      ...notes,
    ].join(" ");
    return {
      ok: true,
      value: {
        as_of: asOf(pack),
        ...(chosen.decks.length === 1 ? { decks: cleanJson(chosen.decks.map(deckRow)) } : {}),
        cards: found.rows,
        ...leftOut,
        ...(found.next ? { truncated: true, next_cursor: cursorText(pack, found.next) } : {}),
        ...(next ? { next } : {}),
      },
    };
  },
};

/** The notes from `start` on that fit, until the answer is full or the call opened its segments; null when one can't be read. */
async function scan(
  { pack, clock }: CardsContext,
  decks: readonly AgentCardsDeck[],
  start: Cursor,
  only: Only,
  words: readonly string[],
): Promise<{ rows: Json[]; next: Cursor | null } | null> {
  const { dayStartHour, segments } = pack.index;
  const now = clock.now();
  const today = learningDay(now, dayStartHour);
  const todayDate = fromDayNumber(today);
  const candidates = decks
    .flatMap((deck) => Array.from({ length: deck.segments }, (_, i) => deck.first + i))
    .filter((number) => number >= start.segment && canHold(segments[number] as AgentCardsSegmentInfo, only, today));
  const paused = new Map(decks.map((deck) => [deck.id, deck.paused]));
  const together = only === "all" && !words.length ? TOGETHER.listing : TOGETHER.filtered;
  const rows: Json[] = [];
  let bytes = FRAME_BYTES;
  let withCards = 0;
  for (let at = 0; at < candidates.length;) {
    const left = Math.min(OPENED_PER_CALL - at, WITH_CARDS_PER_CALL - withCards);
    if (left <= 0) return { rows, next: { segment: candidates[at] as number, note: 0 } };
    const numbers = candidates.slice(at, at + Math.min(together, left));
    at += numbers.length;
    const opened = await pack.segments(numbers, words);
    if (opened === null) return null;
    withCards += opened.filter((cards) => cards.length > 0).length;
    for (const [i, cards] of opened.entries()) {
      const segment = numbers[i] as number;
      for (const [note, all] of byNote(cards).entries()) {
        const first = all[0] as AgentCard;
        if ((segment === start.segment && note < start.note) || !matchesWords(first, words)) continue;
        const derived = all.map((card) => ({
          card,
          now: deriveAgentCard(card.stats, paused.get(card.deck) ?? false, now, dayStartHour),
        }));
        if (!derived.some((row) => fits(row, only, todayDate))) continue;
        const row = noteRow(derived, decks.length > 1 ? first.deck : undefined);
        const more = size(row) + 1;
        if (rows.length && bytes + more > MAX_RESULT_BYTES) return { rows, next: { segment, note } };
        rows.push(row);
        bytes += more;
      }
    }
  }
  return { rows, next: null };
}
