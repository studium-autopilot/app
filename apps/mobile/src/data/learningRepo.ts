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
  type ExtraNew,
  type Note,
  type OptionsVersion,
  type Rating,
  type ReviewEntry,
} from "@studium-autopilot/core";
import { parseJson, type Db } from "./db";
import type { Stamp } from "./stamp";
import type { SyncedTx } from "./syncedTx";
import { noteOf } from "./rowShapes";
import {
  deleteRow,
  isRecord,
  liveRows,
  placeInList,
  putRow,
  rowVersions,
  type RowVersion,
  type Write,
} from "./userRows";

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
const NO_EXTRA_ROW: ExtraNewRow = { ...NO_EXTRA, day: 0 };

/** The decks as stored, in their order: what a write that builds on them reads inside its transaction. */
export async function storedDecks(db: Db): Promise<Deck[]> {
  // Rows come in id order; a stable sort by position keeps that order for ties.
  const deckRows = (await liveRows(db, "deck")).map((row) => row.value).filter(isRecord);
  return [...deckRows]
    .sort((a, b) => Number(a.position) - Number(b.position))
    .map((d): Deck => ({
      id: String(d.id),
      moduleCode: typeof d.moduleCode === "string" ? d.moduleCode : null,
      title: String(d.title),
      paused: d.paused === true,
    }));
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
  const own = await db.get<{ seq: number | null; t: number | null }>(
    "SELECT MAX(seq) AS seq, MAX(t) AS t FROM learning_event WHERE device = ?",
    [deviceId],
  );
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

/**
 * A deck as it is now: one in the list keeps its place, a new one goes to the end (`position` null), a
 * restored one takes `position` where it is free (`placeInList`).
 * `write`: who wrote it and from when it counts, the student now unless said otherwise; resolves whether it was stored (`putRow`).
 */
export async function putDeck(
  db: SyncedTx,
  deck: Deck,
  position: number | null,
  at: Stamp,
  write?: Write,
): Promise<boolean> {
  const value = { ...deck, position: await placeInList(db, "deck", deck.id, position) };
  return putRow(db, "deck", deck.id, value, at, write);
}

export const putNote = (db: SyncedTx, note: StoredNote, at: Stamp, write?: Write): Promise<boolean> =>
  putRow(db, "note", note.id, note, at, write);

/** A tombstone: the deck leaves the list; its notes are deleted with it (`deleteNote`). `write` as in `deleteRow`. */
export async function deleteDeck(db: SyncedTx, id: string, at: Stamp, write?: Write): Promise<void> {
  await deleteRow(db, "deck", id, at, write);
}

/** A tombstone: the note's cards leave the plan, their history stays in the log and returns with the same id. `write` as in `deleteRow`. */
export async function deleteNote(db: SyncedTx, id: string, at: Stamp, write?: Write): Promise<void> {
  await deleteRow(db, "note", id, at, write);
}

/** Who wrote each note of a deck last (`RowVersion`), by note. */
export const noteVersions = (db: Db, deckId: string): Promise<Map<string, RowVersion>> =>
  rowVersions(db, "note", "json_extract(value, '$.deckId') = ?", [deckId]);

export const deckVersion = async (db: Db, id: string): Promise<RowVersion | undefined> =>
  (await rowVersions(db, "deck", "key = ?", [id])).get(id);

/** The notes with a rating of any of their cards, whose ids are the note's own or it with a side's or a gap's suffix. */
export async function ratedNotes(db: Db): Promise<Set<string>> {
  const rows = await db.all<{ card_id: string }>("SELECT DISTINCT card_id FROM review_log");
  return new Set(rows.map((row) => row.card_id.split("-")[0] as string));
}

/** A deleted deck as its tombstone keeps it, with its place in the list, for "Rückgängig"; null when the deck isn't deleted. */
export async function deletedDeck(db: Db, id: string): Promise<{ deck: Deck; position: number } | null> {
  const row = await db.get<{ value: string }>(
    "SELECT value FROM user_row WHERE kind = 'deck' AND key = ? AND deleted = 1",
    [id],
  );
  const value = row ? parseJson<unknown>(row.value, undefined) : undefined;
  if (!isRecord(value) || typeof value.title !== "string") return null;
  const deck: Deck = {
    id,
    moduleCode: typeof value.moduleCode === "string" ? value.moduleCode : null,
    title: value.title,
    paused: value.paused === true,
  };
  return { deck, position: Number(value.position) || 0 };
}

/** A deleted note as its tombstone keeps it, for "Rückgängig"; null when the note isn't deleted. */
export async function deletedNote(db: Db, id: string): Promise<StoredNote | null> {
  const row = await db.get<{ value: string }>(
    "SELECT value FROM user_row WHERE kind = 'note' AND key = ? AND deleted = 1",
    [id],
  );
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
export * from "./learningEventsRepo";
