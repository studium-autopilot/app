/** Learning event log and card-state/review cache persistence in SQLite. */
/**
 * Flashcard storage: decks and notes (user rows of kind `deck` and `note`, `userRows.ts`), the
 * append-only `learning_event` log (the source of truth), and `card_state` / `review_log` as caches of the log. This device's
 * clock comes from the log itself, so it can't fall behind it; today's extra new cards and the options (with their versions) are
 * synced setting rows.
 */
import {
  type CardId,
  type CardState,
  type EventId,
  type LearningEvent,
  type Rating,
  type ReviewEntry,
} from "@studium-autopilot/core";
import { flag, type Db } from "./db";

import type { SyncedTx } from "./syncedTx";

interface EventRow {
  id: string;
  device: string;
  seq: number;
  t: number;
  kind: LearningEvent["kind"];
  card_id: string | null;
  rating: number | null;
  duration_ms: number | null;
  target: string | null;
}

export async function insertEvent(db: SyncedTx, event: LearningEvent, source: string | null = null): Promise<boolean> {
  const rate = event.kind === "rate" ? event : null;
  const changes = await db.run(
    "INSERT OR IGNORE INTO learning_event (id, device, seq, t, kind, card_id, rating, duration_ms, target, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [
      event.id,
      event.device,
      event.seq,
      event.t,
      event.kind,
      "cardId" in event ? event.cardId : null,
      rate ? rate.rating : null,
      rate ? rate.durationMs : null,
      event.kind === "undo" ? event.target : null,
      source,
    ],
  );
  return changes > 0;
}

function eventOfRow(r: EventRow): LearningEvent {
  const header = { id: r.id, device: r.device, seq: r.seq, t: r.t };
  if (r.kind === "rate")
    return {
      ...header,
      kind: "rate",
      cardId: r.card_id ?? "",
      rating: (r.rating ?? 3) as Rating,
      durationMs: r.duration_ms ?? 0,
    };
  if (r.kind === "undo") return { ...header, kind: "undo", target: r.target ?? "" };
  return { ...header, kind: r.kind, cardId: r.card_id ?? "" };
}

export async function allEvents(db: Db): Promise<LearningEvent[]> {
  return (await db.all<EventRow>("SELECT * FROM learning_event")).map(eventOfRow);
}

export async function allEventIds(db: Db): Promise<Set<string>> {
  return new Set((await db.all<{ id: string }>("SELECT id FROM learning_event")).map((r) => r.id));
}

/** Before a full replay writes them again. */
export async function clearCaches(db: Db): Promise<void> {
  await db.run("DELETE FROM card_state");
  await db.run("DELETE FROM review_log");
}

/** A card's events plus every undo event: what `replay` needs for that card. */
export async function eventsForCard(db: Db, cardId: CardId): Promise<LearningEvent[]> {
  const rows = await db.all<EventRow>("SELECT * FROM learning_event WHERE card_id = ? OR kind = 'undo'", [cardId]);
  return rows.map(eventOfRow);
}

export async function putCardState(db: Db, cardId: CardId, s: CardState): Promise<void> {
  await db.run(
    "INSERT OR REPLACE INTO card_state (card_id, phase, step, difficulty, stability, due_at, due_day, interval_days, last_review_at, reps, lapses, suspended, leech, buried_day, introduced_day) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [
      cardId,
      s.phase,
      s.step,
      s.difficulty,
      s.stability,
      s.dueAt,
      s.dueDay,
      s.intervalDays,
      s.lastReviewAt,
      s.reps,
      s.lapses,
      flag(s.suspended),
      flag(s.leech),
      s.buriedDay,
      s.introducedDay,
    ],
  );
}

export async function insertReview(db: Db, r: ReviewEntry): Promise<void> {
  await db.run(
    "INSERT OR REPLACE INTO review_log (event_id, card_id, t, day, rating, phase_before, interval_before, interval_after, duration_ms) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [r.eventId, r.cardId, r.t, r.day, r.rating, r.phaseBefore, r.intervalBefore, r.intervalAfter, r.durationMs],
  );
}

/** After a replay of one card: its review rows as the replay derived them. */
export async function replaceReviews(db: Db, cardId: CardId, reviews: readonly ReviewEntry[]): Promise<void> {
  await db.run("DELETE FROM review_log WHERE card_id = ?", [cardId]);
  for (const review of reviews) if (review.cardId === cardId) await insertReview(db, review);
}

/** The times of the events this device brought into the log (`source` NULL): sync counts them per month. */
export async function ownEventTimes(db: Db): Promise<number[]> {
  return (await db.all<{ t: number }>("SELECT t FROM learning_event WHERE source IS NULL")).map((r) => r.t);
}

/** The events this device brought into the log from `from` up to `to`: one of its month files. */
export async function ownEventsBetween(db: Db, from: number, to: number): Promise<LearningEvent[]> {
  return (
    await db.all<EventRow>("SELECT * FROM learning_event WHERE source IS NULL AND t >= ? AND t < ?", [from, to])
  ).map(eventOfRow);
}

/**
 * The events other devices' files brought into the log (`source` not NULL, not `me`), by id with their folder and time: what this
 * device holds of each other folder and month, which it carries to the backends whose files lack it (`services/sync/carry.ts`).
 */
export async function carriedEventKeys(db: Db, me: string): Promise<{ id: string; source: string; t: number }[]> {
  return db.all<{ id: string; source: string; t: number }>(
    "SELECT id, source, t FROM learning_event WHERE source IS NOT NULL AND source != ?",
    [me],
  );
}

/** The events of one other device's folder from `from` up to `to`: what this device writes to that folder's month file. */
export async function eventsOfSourceBetween(
  db: Db,
  source: string,
  from: number,
  to: number,
): Promise<LearningEvent[]> {
  return (
    await db.all<EventRow>("SELECT * FROM learning_event WHERE source = ? AND t >= ? AND t < ?", [source, from, to])
  ).map(eventOfRow);
}

/** The card of each named event the log holds (an undo's target). */
export async function cardsOfEvents(db: Db, ids: readonly EventId[]): Promise<Map<EventId, CardId>> {
  if (ids.length === 0) return new Map();
  const rows = await db.all<{ id: string; card_id: string | null }>(
    "SELECT id, card_id FROM learning_event WHERE id IN (SELECT value FROM json_each(?))",
    [JSON.stringify(ids)],
  );
  return new Map(rows.filter((r) => r.card_id !== null).map((r) => [r.id, r.card_id as string]));
}

/** The events of some cards plus every undo: what `replay` needs for them. */
export async function eventsForCards(db: Db, cards: ReadonlySet<CardId>): Promise<LearningEvent[]> {
  const rows = await db.all<EventRow>(
    "SELECT * FROM learning_event WHERE kind = 'undo' OR card_id IN (SELECT value FROM json_each(?))",
    [JSON.stringify([...cards])],
  );
  return rows.map(eventOfRow);
}
