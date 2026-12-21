/**
 * The learning part of the snapshot: deck rows and today's counts from core's day plan (limits counted over the whole
 * collection), and lazy notes, a note's cards and statistics per deck, all from the in-memory tables. The study plan is
 * `planView.ts` (`snapshot.plan`).
 */
import {
  cardsOfNote,
  cardStatus,
  checkOverview,
  collectionStats,
  currentOptions,
  dayPlan,
  deckStage,
  fromDayNumber,
  isLearnt,
  learningDay,
  limitKey,
  NO_EXTRA,
  reviewDay,
  type CardId,
  type CheckOverview,
  type CardState,
  type Clock,
  type CollectionStats,
  type Deck,
  type DeckId,
  type LearningOptions,
  type OptionsVersion,
  type PlanCard,
  type ReviewEntry,
  type StudyScope,
} from "@studium-autopilot/core";
import type { ExtraNewRow, StoredNote } from "../data/learningRepo";
import type { DeckRow, LearningSnapshot, NoteCard } from "../state/learning";
import { memo } from "./memo";

export interface CardIndex {
  /** Every card of the collection, in deck and note order. */
  cards: readonly PlanCard[];
  card: ReadonlyMap<CardId, { note: StoredNote; ord: number; deck: Deck }>;
  notesByDeck: ReadonlyMap<DeckId, readonly StoredNote[]>;
}

export function cardIndex(decks: readonly Deck[], notes: readonly StoredNote[]): CardIndex {
  const notesByDeck = new Map<DeckId, StoredNote[]>();
  for (const note of notes) {
    const list = notesByDeck.get(note.deckId);
    if (list) list.push(note);
    else notesByDeck.set(note.deckId, [note]);
  }
  const cards: PlanCard[] = [];
  const card = new Map<CardId, { note: StoredNote; ord: number; deck: Deck }>();
  for (const deck of decks) {
    const own = (notesByDeck.get(deck.id) ?? []).sort((a, b) => a.position - b.position);
    for (const note of own) {
      for (const ref of cardsOfNote(note)) {
        card.set(ref.id, { note, ord: ref.ord, deck });
        cards.push({
          id: ref.id,
          noteId: note.id,
          deckId: deck.id,
          limitKey: limitKey(deck),
          position: cards.length,
          paused: deck.paused,
        });
      }
    }
  }
  return { cards, card, notesByDeck };
}

export function planFor(
  index: CardIndex,
  states: ReadonlyMap<CardId, CardState>,
  reviews: readonly ReviewEntry[],
  extra: ExtraNewRow,
  scope: StudyScope,
  now: number,
  options: LearningOptions,
) {
  const day = learningDay(now, options.dayStartHour);
  return dayPlan({
    cards: index.cards,
    scope,
    states,
    reviews: reviews.filter((r) => r.day === day),
    options,
    now,
    extraNew: extra.day === day ? extra : NO_EXTRA,
  });
}

export interface LearningInput {
  decks: readonly Deck[];
  notes: readonly StoredNote[];
  states: ReadonlyMap<CardId, CardState>;
  reviews: readonly ReviewEntry[];
  extraNew: ExtraNewRow;
  options: readonly OptionsVersion[];
}

export interface LearningView {
  index(decks: readonly Deck[], notes: readonly StoredNote[]): CardIndex;
  snapshot(input: LearningInput): LearningSnapshot;
}

/** The memo key of the counts beside the data: learning steps come due by the clock alone, so the counts follow within a minute. */
const MINUTE_MS = 60_000;

/** `clock` gives "now" for learning steps due within 20 minutes; counts are keyed per minute, learning day and every change. */
export function createLearningView(clock: Clock): LearningView {
  const index = memo(cardIndex);
  const counts = memo(
    (
      minute: number,
      cards: CardIndex,
      decks: readonly Deck[],
      states: ReadonlyMap<CardId, CardState>,
      reviews: readonly ReviewEntry[],
      extra: ExtraNewRow,
      day: number,
      options: LearningOptions,
    ) => {
      const now = Math.max(clock.now(), minute * MINUTE_MS);
      // Today's reviews once, not once per deck; the cards grouped by deck in one pass.
      const today = reviews.filter((r) => r.day === day);
      const perDeck = new Map<DeckId, (CardState | undefined)[]>();
      for (const card of cards.cards) {
        const list = perDeck.get(card.deckId);
        if (list) list.push(states.get(card.id));
        else perDeck.set(card.deckId, [states.get(card.id)]);
      }
      const rows: DeckRow[] = decks.map((deck) => {
        const plan = planFor(cards, states, today, extra, { kind: "deck", deckId: deck.id }, now, options);
        const own = perDeck.get(deck.id) ?? [];
        return {
          deck,
          cardCount: own.length,
          stage: deckStage(own),
          learntCount: own.filter((s) => isLearnt(s) && !s?.suspended).length,
          newCount: plan.new.length,
          dueCount: plan.due.length,
          learningCount: plan.learningNow.length,
          heldBack: plan.heldBack.length,
        };
      });
      const all = planFor(cards, states, today, extra, { kind: "all" }, now, options);
      const statsCache = new Map<string, CollectionStats>();
      const stats = (deckId: DeckId | null): CollectionStats => {
        const key = deckId ?? "";
        let value = statsCache.get(key);
        if (!value) {
          const subset = cards.cards
            .filter((c) => deckId === null || c.deckId === deckId)
            .map((c) => ({ id: c.id, paused: c.paused }));
          value = collectionStats(subset, states, reviews, day, options.dayStartHour);
          statsCache.set(key, value);
        }
        return value;
      };
      const noteCards = (noteId: string): NoteCard[] =>
        cards.cards
          .filter((c) => c.noteId === noteId)
          .map((c) => {
            const state = states.get(c.id);
            const status = cardStatus(state, day, c.paused);
            // A review card not learnt yet comes on the day "Lernen" brings it; a learnt one only in a check, never due.
            const scheduled = status === "due" || status === "scheduled";
            const next = scheduled && state ? reviewDay(state) : null;
            return {
              cardId: c.id,
              ord: cards.card.get(c.id)?.ord ?? 0,
              status: scheduled ? (next !== null && next <= day ? "due" : "scheduled") : status,
              due: next !== null && next > day ? fromDayNumber(next) : null,
              lapses: state?.lapses ?? 0,
              leech: state?.leech ?? false,
              learnt: isLearnt(state),
              reviews: reviews.filter((r) => r.cardId === c.id),
            };
          });
      const checkCache = new Map<string, CheckOverview>();
      const check = (scope: { limitKey: string } | { deckId: DeckId } | null): CheckOverview => {
        const study: StudyScope = !scope
          ? { kind: "all" }
          : "limitKey" in scope
            ? { kind: "limitKey", key: scope.limitKey }
            : { kind: "deck", deckId: scope.deckId };
        const key = JSON.stringify(study);
        let value = checkCache.get(key);
        if (!value) {
          value = checkOverview({
            cards: cards.cards,
            scope: study,
            states,
            now,
            dayStartHour: options.dayStartHour,
            weights: options.weights,
          });
          checkCache.set(key, value);
        }
        return value;
      };
      return {
        rows,
        due: {
          new: all.new.length,
          review: all.due.length,
          learning: all.learningNow.length,
          heldBack: all.heldBack.length,
        },
        stats,
        noteCards,
        check,
      };
    },
  );
  const snapshot = memo(
    (cards: CardIndex, counted: ReturnType<typeof counts>, options: LearningOptions): LearningSnapshot => ({
      decks: counted.rows,
      due: counted.due,
      notes: (deckId) => cards.notesByDeck.get(deckId) ?? [],
      noteCards: counted.noteCards,
      stats: counted.stats,
      check: counted.check,
      options,
    }),
  );

  return {
    index,
    snapshot(input) {
      const cards = index(input.decks, input.notes);
      const options = currentOptions(input.options);
      const now = clock.now();
      const day = learningDay(now, options.dayStartHour);
      const counted = counts(
        Math.floor(now / MINUTE_MS),
        cards,
        input.decks,
        input.states,
        input.reviews,
        input.extraNew,
        day,
        options,
      );
      return snapshot(cards, counted, options);
    },
  };
}
