/**
 * Flashcard storage: decks and notes (user rows of kind `deck` and `note`, `userRows.ts`), the
 * append-only `learning_event` log (the source of truth), and `card_state` / `review_log` as caches of the log. This device's
 * clock comes from the log itself, so it can't fall behind it; today's extra new cards and the options (with their versions) are
 * synced setting rows.
 */
import {
  NO_EXTRA,
  optionVersionsRow,
  readOptionVersions,
  type CardId,
  type CardPhase,
  type CardState,
  type Deck,
  type DeviceClock,
  type EventId,
  type ExtraNew,
  type LearningEvent,
  type Note,
  type OptionsVersion,
  type Rating,
  type ReviewEntry,
} from "@studium-autopilot/core";
import { flag, parseJson, type Db } from "./db";
import type { Stamp } from "./stamp";
import type { SyncedTx } from "./syncedTx";
import { noteOf } from "./rowShapes";
import { deleteRow, isRecord, liveRows, putRow } from "./userRows";

export interface StoredNote extends Note {
  sourceKey: string | null;
}

/** "More new cards today" for one learning day; another day means none. */
export interface ExtraNewRow extends ExtraNew {
  day: number;
}

export interface LearningState {
  /** In deck order. */
  decks: readonly Deck[];
  notes: readonly StoredNote[];
  states: ReadonlyMap<CardId, CardState>;
  reviews: readonly ReviewEntry[];
  clock: DeviceClock;
  extraNew: ExtraNewRow;
  /** The student's options, oldest version first; none: the defaults. */
  options: readonly OptionsVersion[];
}

interface CardStateRow {
  card_id: string;
  phase: CardPhase;
  step: number;
  difficulty: number;
  stability: number;
  due_at: number;
  due_day: number;
  interval_days: number;
  last_review_at: number;
  reps: number;
  lapses: number;
  suspended: number;
  leech: number;
  buried_day: number | null;
  introduced_day: number | null;
}
interface ReviewRow {
  event_id: string;
  card_id: string;
  t: number;
  day: number;
  rating: Rating;
  phase_before: CardPhase;
  interval_before: number;
  interval_after: number;
  duration_ms: number;
}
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

const NO_EXTRA_ROW: ExtraNewRow = { ...NO_EXTRA, day: 0 };

/** The decks as stored, in their order: what a write that builds on them reads inside its transaction. */
export async function storedDecks(db: Db): Promise<Deck[]> {
  // Rows come in id order; a stable sort by position keeps that order for ties.
  const deckRows = (await liveRows(db, "deck")).map((row) => row.value).filter(isRecord);
  return [...deckRows]
    .sort((a, b) => Number(a.position) - Number(b.position))
    .map((d): Deck => ({ id: String(d.id), moduleCode: typeof d.moduleCode === "string" ? d.moduleCode : null, title: String(d.title), paused: d.paused === true }));
}

/** The notes as stored, by deck and position; read as `storedDecks` is. */
export async function storedNotes(db: Db): Promise<StoredNote[]> {
  return (await liveRows(db, "note"))
    .map((row) => row.value)
    .flatMap((value) => noteOf(value) ?? [])
    .sort((a, b) => (a.deckId < b.deckId ? -1 : a.deckId > b.deckId ? 1 : a.position - b.position));
}

/** "Noch 10 neue" as stored; read as `storedDecks` is. */
export async function storedExtraNew(db: Db): Promise<ExtraNewRow> {
  const extra = (await liveRows(db, "setting")).find((row) => row.key === "extraNew")?.value;
  return isExtraNewRow(extra) ? extra : NO_EXTRA_ROW;
}

/**
 * The clock's `lastT` is this device's latest event; the time its next event takes comes from the device's one clock
 * (`data/stamp.ts`), which starts after every stamp the database holds, other devices' capped.
 */
export async function loadLearning(db: Db, deviceId: string): Promise<LearningState> {
  const decks = await storedDecks(db);
  const notes = await storedNotes(db);
  const states = new Map<CardId, CardState>();
  for (const r of await db.all<CardStateRow>("SELECT * FROM card_state")) states.set(r.card_id, stateOfRow(r));
  const reviews = (await db.all<ReviewRow>("SELECT * FROM review_log ORDER BY t, event_id")).map(reviewOfRow);
  const own = await db.get<{ seq: number | null; t: number | null }>("SELECT MAX(seq) AS seq, MAX(t) AS t FROM learning_event WHERE device = ?", [deviceId]);
  const clock: DeviceClock = { device: deviceId, nextSeq: own?.seq == null ? 0 : own.seq + 1, lastT: own?.t ?? 0 };
  const options = await loadOptionVersions(db);
  return { decks, notes, states, reviews, clock, extraNew: await storedExtraNew(db), options };
}

const OPTIONS_KEY = "learningOptions";

export async function loadOptionVersions(db: Db): Promise<OptionsVersion[]> {
  return readOptionVersions((await liveRows(db, "setting")).find((row) => row.key === OPTIONS_KEY)?.value);
}

/** The latest time in the log, any device; a new options version starts after it. */
export async function latestEventTime(db: Db): Promise<number> {
  return (await db.get<{ t: number | null }>("SELECT MAX(t) AS t FROM learning_event"))?.t ?? 0;
}

export async function putOptionVersions(db: SyncedTx, versions: readonly OptionsVersion[], at: Stamp): Promise<void> {
  await putRow(db, "setting", OPTIONS_KEY, optionVersionsRow(versions), at);
}

const isExtraNewRow = (value: unknown): value is ExtraNewRow =>
  isRecord(value) && typeof value.day === "number" && typeof value.total === "number" && isRecord(value.perKey);

export async function putExtraNew(db: SyncedTx, extra: ExtraNewRow, at: Stamp): Promise<void> {
  await putRow(db, "setting", "extraNew", extra, at);
}

const stateOfRow = (r: CardStateRow): CardState => ({
  phase: r.phase,
  step: r.step,
  difficulty: r.difficulty,
  stability: r.stability,
  dueAt: r.due_at,
  dueDay: r.due_day,
  intervalDays: r.interval_days,
  lastReviewAt: r.last_review_at,
  reps: r.reps,
  lapses: r.lapses,
  suspended: r.suspended === 1,
  leech: r.leech === 1,
  buriedDay: r.buried_day,
  introducedDay: r.introduced_day,
});

const reviewOfRow = (r: ReviewRow): ReviewEntry => ({
  eventId: r.event_id,
  cardId: r.card_id,
  t: r.t,
  day: r.day,
  rating: r.rating,
  phaseBefore: r.phase_before,
  intervalBefore: r.interval_before,
  intervalAfter: r.interval_after,
  durationMs: r.duration_ms,
});

export async function putDeck(db: SyncedTx, deck: Deck, position: number, at: Stamp): Promise<void> {
  await putRow(db, "deck", deck.id, { ...deck, position }, at);
}

export async function putNote(db: SyncedTx, note: StoredNote, at: Stamp): Promise<void> {
  await putRow(db, "note", note.id, note, at);
}

/** A tombstone: the deck leaves the list; its notes are deleted with it (`deleteNote`). */
export async function deleteDeck(db: SyncedTx, id: string, at: Stamp): Promise<void> {
  await deleteRow(db, "deck", id, at);
}

/** A tombstone: the note's cards leave the plan, their history stays in the log and returns with the same id. */
export async function deleteNote(db: SyncedTx, id: string, at: Stamp): Promise<void> {
  await deleteRow(db, "note", id, at);
}

/** A deleted deck as its tombstone keeps it, with its place in the list, for "Rückgängig"; null when the deck isn't deleted. */
export async function deletedDeck(db: Db, id: string): Promise<{ deck: Deck; position: number; at: number } | null> {
  const row = await db.get<{ value: string; updated_at: number }>("SELECT value, updated_at FROM user_row WHERE kind = 'deck' AND key = ? AND deleted = 1", [id]);
  const value = row ? parseJson<unknown>(row.value, undefined) : undefined;
  if (!isRecord(value) || typeof value.title !== "string") return null;
  const deck: Deck = { id, moduleCode: typeof value.moduleCode === "string" ? value.moduleCode : null, title: value.title, paused: value.paused === true };
  return { deck, position: Number(value.position) || 0, at: row?.updated_at ?? 0 };
}

/** A deleted note as its tombstone keeps it, for "Rückgängig"; null when the note isn't deleted. */
export async function deletedNote(db: Db, id: string): Promise<StoredNote | null> {
  const row = await db.get<{ value: string }>("SELECT value FROM user_row WHERE kind = 'note' AND key = ? AND deleted = 1", [id]);
  const value = row ? parseJson<unknown>(row.value, undefined) : undefined;
  return noteOf(value);
}

/** Every note id ever used, deleted ones included, so a new id never reuses an old card's history. */
export async function allNoteIds(db: Db): Promise<Map<string, string>> {
  const rows = await db.all<{ id: string; deck_id: string }>(
    "SELECT key AS id, json_extract(value, '$.deckId') AS deck_id FROM user_row WHERE kind = 'note'",
  );
  return new Map(rows.map((r) => [r.id, r.deck_id]));
}

/**
 * `source`: the device whose sync file brought the event; null when this device brought it into the log (rated or imported
 * here), so its own sync files carry it. An event already in the log stays as it is. Resolves whether it was new.
 */
export async function insertEvent(db: SyncedTx, event: LearningEvent, source: string | null = null): Promise<boolean> {
  const rate = event.kind === "rate" ? event : null;
  const changes = await db.run(
    "INSERT OR IGNORE INTO learning_event (id, device, seq, t, kind, card_id, rating, duration_ms, target, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    [
      event.id, event.device, event.seq, event.t, event.kind,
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
  if (r.kind === "rate") return { ...header, kind: "rate", cardId: r.card_id ?? "", rating: (r.rating ?? 3) as Rating, durationMs: r.duration_ms ?? 0 };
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
    [cardId, s.phase, s.step, s.difficulty, s.stability, s.dueAt, s.dueDay, s.intervalDays, s.lastReviewAt, s.reps, s.lapses,
      flag(s.suspended), flag(s.leech), s.buriedDay, s.introducedDay],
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
  return (await db.all<EventRow>("SELECT * FROM learning_event WHERE source IS NULL AND t >= ? AND t < ?", [from, to])).map(eventOfRow);
}

/**
 * The events other devices' files brought into the log (`source` not NULL, not `me`), by id with their folder and time: what this
 * device holds of each other folder and month, which it carries to the backends whose files lack it (`services/sync/carry.ts`).
 */
export async function carriedEventKeys(db: Db, me: string): Promise<{ id: string; source: string; t: number }[]> {
  return db.all<{ id: string; source: string; t: number }>("SELECT id, source, t FROM learning_event WHERE source IS NOT NULL AND source != ?", [me]);
}

/** The events of one other device's folder from `from` up to `to`: what this device writes to that folder's month file. */
export async function eventsOfSourceBetween(db: Db, source: string, from: number, to: number): Promise<LearningEvent[]> {
  return (await db.all<EventRow>("SELECT * FROM learning_event WHERE source = ? AND t >= ? AND t < ?", [source, from, to])).map(eventOfRow);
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
