/**
 * Builds agent cards v1 from the app's tables: each deck's notes with their cards' state tuples, a deck's lapsed notes first
 * (most lapses first, then deck order) and the rest in deck order, cut into segments, and the index. Linear in notes, cards and
 * ratings: the review log is read once into a map, notes are grouped by deck once, nothing per card scans a list.
 */
import { cardsOfNote, type Deck, type DeckId, type Note } from "../learning/cards";
import type { CardState } from "../learning/cardState";
import type { CardId } from "../learning/events";
import type { ReviewEntry } from "../learning/replay";
import { agentDueDay } from "./derive";
import { cutDeck, type NoteEntry } from "./segments";
import { encodeCard, type RatingSummary } from "./stateTuple";
import { AGENT_CARDS_VERSION, type AgentCardsBuilt, type AgentCardsSegmentInfo } from "./types";

export interface AgentCardsInput {
  /** Every deck in the student's order. */
  decks: readonly Deck[];
  notes: readonly Note[];
  states: ReadonlyMap<CardId, CardState>;
  reviews: readonly Pick<ReviewEntry, "cardId" | "t" | "rating">[];
  /** The newest options' day start (`currentOptions`). */
  dayStartHour: number;
  /** Decks to name in the index without their cards. */
  leaveOut?: ReadonlySet<DeckId>;
}

function ratingsByCard(reviews: AgentCardsInput["reviews"]): Map<CardId, RatingSummary> {
  const out = new Map<CardId, RatingSummary>();
  for (const r of reviews) {
    let summary = out.get(r.cardId);
    if (!summary) out.set(r.cardId, (summary = { last: r.rating, t: r.t, again: 0 }));
    else if (r.t >= summary.t) {
      summary.last = r.rating;
      summary.t = r.t;
    }
    if (r.rating === 1) summary.again++;
  }
  return out;
}

/** Learning day a card is due, for the index, as `deriveAgentCard` dates it; null for new, suspended and learnt cards. */
function dueDayOf(state: CardState | undefined, dayStartHour: number): number | null {
  return !state || state.suspended ? null : agentDueDay(state, dayStartHour);
}

function noteEntry(note: Note, rank: number, input: AgentCardsInput, ratings: ReadonlyMap<CardId, RatingSummary>) {
  const entry: NoteEntry & { lapses: number; suspended: number } = {
    note,
    rank,
    cards: [],
    counts: { cards: 0, new: 0, lapsed: 0, leech: 0 },
    earliestDue: null,
    lapses: 0,
    suspended: 0,
  };
  const cards: NoteEntry["cards"][number][] = [];
  for (const ref of cardsOfNote(note)) {
    const state = input.states.get(ref.id);
    cards.push(encodeCard(state, ratings.get(ref.id)));
    entry.counts.cards++;
    if (!state || state.phase === "new") entry.counts.new++;
    if (state && state.lapses > 0) entry.counts.lapsed++;
    if (state?.leech) entry.counts.leech++;
    if (state?.suspended) entry.suspended++;
    entry.lapses += state?.lapses ?? 0;
    const due = dueDayOf(state, input.dayStartHour);
    if (due !== null && (entry.earliestDue === null || due < entry.earliestDue)) entry.earliestDue = due;
  }
  entry.cards = cards;
  return entry;
}

function deckFields(deck: Deck) {
  return {
    id: deck.id,
    title: deck.title,
    ...(deck.moduleCode !== null ? { module: deck.moduleCode } : {}),
    ...(deck.paused ? { paused: true } : {}),
  };
}

export function buildAgentCards(input: AgentCardsInput): AgentCardsBuilt {
  const ratings = ratingsByCard(input.reviews);
  const notesByDeck = new Map<DeckId, Note[]>();
  for (const note of input.notes) {
    const list = notesByDeck.get(note.deckId);
    if (list) list.push(note);
    else notesByDeck.set(note.deckId, [note]);
  }
  const decks: object[] = [];
  const segmentInfos: AgentCardsSegmentInfo[] = [];
  const segments: { deck: DeckId; json: string }[] = [];
  const leftOut: object[] = [];

  for (const deck of input.decks) {
    const notes = [...(notesByDeck.get(deck.id) ?? [])].sort((a, b) => a.position - b.position);
    if (input.leaveOut?.has(deck.id)) {
      let cards = 0;
      for (const note of notes) cards += cardsOfNote(note).length;
      leftOut.push({ ...deckFields(deck), notes: notes.length, cards });
      continue;
    }
    const entries = notes.map((note, rank) => noteEntry(note, rank, input, ratings));
    const ordered = [...entries].sort((a, b) => b.lapses - a.lapses || a.rank - b.rank);
    const cut = cutDeck(deck.id, ordered);
    const counts = { notes: entries.length, cards: 0, new: 0, lapsed: 0, leech: 0, suspended: 0 };
    for (const entry of entries) {
      counts.cards += entry.counts.cards;
      counts.new += entry.counts.new;
      counts.lapsed += entry.counts.lapsed;
      counts.leech += entry.counts.leech;
      counts.suspended += entry.suspended;
    }
    const deckIndex = decks.length;
    decks.push({
      ...deckFields(deck),
      ...counts,
      first: segmentInfos.length,
      segments: cut.segments.length,
      ...(cut.tooLarge.length ? { tooLarge: cut.tooLarge } : {}),
    });
    for (const segment of cut.segments) {
      segmentInfos.push({ deck: deckIndex, ...segment.info });
      segments.push({ deck: deck.id, json: segment.json });
    }
  }

  const index = {
    v: AGENT_CARDS_VERSION,
    dayStartHour: input.dayStartHour,
    decks,
    segments: segmentInfos.map((s) => [s.deck, s.notes, s.cards, s.new, s.lapsed, s.leech, s.earliestDue ?? 0]),
    leftOut,
  };
  return { index: JSON.stringify(index), segments };
}
