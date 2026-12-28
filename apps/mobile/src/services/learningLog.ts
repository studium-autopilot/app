/**
 * Writes to the learning log with these call sequences:
 * - rating, undo (an `undo` event naming the rating), suspend, unsuspend, reset, bury: in one transaction, stamp the event
 *   (`writeEvent`), store it and `replay` that card from its history as the transaction sees it → overwrite its state and review
 *   rows;
 * - when another device's options change how events already applied are scheduled (sync), and when the demo is set up: every
 *   card replayed from the whole log.
 * Every event is scheduled with the options version of its time (`optionsAt`), so a live step and a replay agree. The
 * in-memory tables are replaced afterwards, so the snapshot sees the change.
 */
import {
  MAX_ANSWER_MS,
  newCardState,
  replay,
  type CardAction,
  type CardId,
  type CardState,
  type EventBody,
  type Rating,
  type ReviewEntry,
} from "@studium-autopilot/core";
import {
  allEvents,
  clearCaches,
  eventsForCard,
  insertEvent,
  insertReview,
  loadOptionVersions,
  putCardState,
  replaceReviews,
} from "../data/learningRepo";
import type { Db } from "../data/db";
import { writeEvent } from "./rowWrite";
import type { Runtime } from "./runtime";

export interface Rated {
  eventId: string;
  before: CardState | undefined;
  after: CardState;
}

/**
 * Stamps and stores one event of a card and rewrites the card's cached state and review rows in one transaction, replayed from
 * the card's history as the transaction sees it: a sync that merged another device's events of the card a moment earlier counts,
 * and a state worked out before the transaction never overwrites it. Then the in-memory tables.
 */
async function logCardEvent<B extends EventBody>(
  rt: Runtime,
  body: B,
  cardId: CardId,
): Promise<{ eventId: string; state: CardState }> {
  const { event, clock, state, reviews } = await writeEvent(rt, body, async (tx, { event, clock }) => {
    await insertEvent(tx, event);
    const result = replay(await eventsForCard(tx, cardId), new Set([cardId]), await loadOptionVersions(tx));
    const replayed = {
      state: result.states.get(cardId) ?? newCardState(),
      reviews: result.reviews.filter((r) => r.cardId === cardId),
    };
    await putCardState(tx, cardId, replayed.state);
    await replaceReviews(tx, cardId, replayed.reviews);
    return { event, clock, ...replayed };
  });
  const states = new Map(rt.learning.states);
  states.set(cardId, state);
  const others: ReviewEntry[] = rt.learning.reviews.filter((r) => r.cardId !== cardId);
  const held = rt.learning.clock;
  rt.learning = {
    ...rt.learning,
    states,
    reviews: [...others, ...reviews],
    // A copy loaded under another id (before a rename) holds nothing of this one's log.
    clock:
      held.device === clock.device
        ? { ...clock, nextSeq: Math.max(clock.nextSeq, held.nextSeq), lastT: Math.max(clock.lastT, held.lastT) }
        : clock,
  };
  return { eventId: event.id, state };
}

export async function rateCard(rt: Runtime, cardId: CardId, rating: Rating, durationMs: number): Promise<Rated> {
  const duration = Math.min(Math.max(0, Math.round(durationMs)), MAX_ANSWER_MS);
  const before = rt.learning.states.get(cardId);
  const { eventId, state } = await logCardEvent(rt, { kind: "rate", cardId, rating, durationMs: duration }, cardId);
  return { eventId, before, after: state };
}

/** Suspends, resumes, resets or buries a card. Resolves with the event's id, for `undoRating`, which takes these back too. */
export async function cardAction(rt: Runtime, cardId: CardId, kind: CardAction): Promise<string> {
  return (await logCardEvent(rt, { kind, cardId }, cardId)).eventId;
}

/**
 * Rewrites both caches from the whole log, inside the caller's transaction; the caller reloads the in-memory tables. For
 * another device's options that change how events already applied here are scheduled (sync), and the demo's history.
 */
export async function replayAll(db: Db): Promise<void> {
  const { states, reviews } = replay(await allEvents(db), undefined, await loadOptionVersions(db));
  await clearCaches(db);
  for (const [cardId, state] of states) await putCardState(db, cardId, state);
  for (const review of reviews) await insertReview(db, review);
}

/** Takes back one rating or action; the card's state is recomputed from its whole history without it. */
export async function undoRating(rt: Runtime, eventId: string, cardId: CardId): Promise<CardState> {
  return (await logCardEvent(rt, { kind: "undo", target: eventId }, cardId)).state;
}
