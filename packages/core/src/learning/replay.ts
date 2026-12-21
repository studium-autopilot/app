/**
 * Event log → card states and the derived review log. The app keeps both as caches (`card_state`, `review_log`), updated per
 * event with `applyCardEvent`. `replay` recomputes cards from their events: after an undo, after an import, and for the cards
 * that events from another device touch. Every event concerns one card (an undo the card of its target), so replaying the
 * touched cards always gives the states a full replay would, in any arrival order. Each event is scheduled with the options
 * version of its time (`optionsAt`), the same one it was applied with live.
 */
import { newCardState, type CardPhase, type CardState } from "./cardState";
import { learningDay } from "./day";
import { sortEvents, type CardEvent, type CardId, type EventId, type LearningEvent } from "./events";
import type { Rating } from "./fsrs";
import { DEFAULT_LEARNING_OPTIONS, optionsAt, type OptionsVersion, type SchedulingOptions } from "./options";
import { applyCardAction, rateCard } from "./scheduler";

/** One rating as it happened; derived from the log, one `review_log` row. */
export interface ReviewEntry {
  eventId: EventId;
  cardId: CardId;
  t: number;
  /** Learning day of the rating. */
  day: number;
  rating: Rating;
  phaseBefore: CardPhase;
  intervalBefore: number;
  /** Review interval in days after the rating; 0 when the card went (back) into a learning step. */
  intervalAfter: number;
  durationMs: number;
}

export interface ReplayResult {
  states: Map<CardId, CardState>;
  reviews: ReviewEntry[];
}

/** The state change of one card event; the same step for a live action and a replay. */
export function applyCardEvent(
  state: CardState | undefined,
  event: CardEvent,
  options: SchedulingOptions = DEFAULT_LEARNING_OPTIONS,
): { state: CardState; review: ReviewEntry | null } {
  const before = state ?? newCardState();
  if (event.kind !== "rate")
    return { state: applyCardAction(before, event.kind, event.t, options.dayStartHour), review: null };
  const after = rateCard(before, event.rating, { cardId: event.cardId, options, now: event.t });
  const review: ReviewEntry = {
    eventId: event.id,
    cardId: event.cardId,
    t: event.t,
    day: learningDay(event.t, options.dayStartHour),
    rating: event.rating,
    phaseBefore: before.phase,
    intervalBefore: before.intervalDays,
    intervalAfter: after.phase === "review" ? after.intervalDays : 0,
    durationMs: event.durationMs,
  };
  return { state: after, review };
}

/** Ids that some undo event in `events` cancels. Undo events themselves can't be undone. */
function undoneIds(events: readonly LearningEvent[]): Set<EventId> {
  const kinds = new Map(events.map((e) => [e.id, e.kind]));
  const out = new Set<EventId>();
  for (const e of events) if (e.kind === "undo" && kinds.get(e.target) !== "undo") out.add(e.target);
  return out;
}

/**
 * Recomputes card states from events in any order (duplicates are fine). Pass all events, or for some cards their events plus
 * the undo events naming them; `cards` limits the result to those cards and gives each of them a state (an all-undone card is
 * new again, so the app overwrites its cached row). `versions`: the student's options, none for the defaults.
 */
export function replay(
  events: readonly LearningEvent[],
  cards?: ReadonlySet<CardId>,
  versions: readonly OptionsVersion[] = [],
): ReplayResult {
  const sorted = sortEvents(events);
  const undone = undoneIds(sorted);
  const states = new Map<CardId, CardState>();
  const reviews: ReviewEntry[] = [];
  for (const event of sorted) {
    if (event.kind === "undo" || undone.has(event.id)) continue;
    if (cards && !cards.has(event.cardId)) continue;
    const step = applyCardEvent(states.get(event.cardId), event, optionsAt(versions, event.t));
    states.set(event.cardId, step.state);
    if (step.review) reviews.push(step.review);
  }
  if (cards) for (const id of cards) if (!states.has(id)) states.set(id, newCardState());
  return { states, reviews };
}

/**
 * The cards new events change, which a sync replays (docs/learning.md › App integration): each card event's card, and for an
 * undo the card of its target, among the new events or through `cardOf` among those the device already holds. An undo whose
 * target is nowhere yet changes nothing; its card is replayed, this undo included, when the target arrives.
 */
export function touchedCards(events: readonly LearningEvent[], cardOf: (id: EventId) => CardId | null): Set<CardId> {
  const cards = new Map<EventId, CardId>();
  for (const event of events) if (event.kind !== "undo") cards.set(event.id, event.cardId);
  const touched = new Set(cards.values());
  for (const event of events) {
    if (event.kind !== "undo") continue;
    const card = cards.get(event.target) ?? cardOf(event.target);
    if (card !== null) touched.add(card);
  }
  return touched;
}
