/**
 * Decks and notes: renaming, moving, pausing and deleting decks, the card form, "more new cards today", the options, the import
 * (plain-text card form or Anki/Quizlet TSV → `planImport` preview → one transaction), and new ids. Note ids keep the plugin's form (`k` + 6
 * characters) and are never reused, deleted notes included, so a new note can't inherit another card's review history. Each write
 * is one transaction stamped inside it (`writeRows`), the decks and notes it builds on read there as stored.
 */
import {
  isSeparated,
  isTable,
  currentOptions,
  learningDay,
  moreNew,
  newNoteId,
  NO_EXTRA,
  parseCardText,
  parseTsv,
  planImport,
  withOptions,
  type Deck,
  type DeckId,
  type EditableOptions,
  type ExistingNote,
  type ImportNote,
  type ModuleCode,
  type StudyScope,
} from "@studium-autopilot/core";
import {
  allNoteIds,
  deleteDeck,
  deletedNote,
  deleteNote,
  latestEventTime,
  loadOptionVersions,
  putDeck,
  putExtraNew,
  putNote,
  putOptionVersions,
  storedDecks,
  storedExtraNew,
  storedNotes,
  type StoredNote,
} from "../data/learningRepo";
import type { DeckPatch, ImportPreview, NoteInput } from "../state/learning";
import { deleteDeckWithNotes } from "./deckDeletes";
import type { CardFacts } from "./cardFacts";
import { cardIndex, planFor } from "./learningView";
import { randomId } from "./randomId";
import { writeRows } from "./rowWrite";
import type { Runtime } from "./runtime";

export async function addDeck(rt: Runtime, input: { title: string; moduleCode: ModuleCode | null }): Promise<DeckId> {
  const deck = {
    id: `deck-${randomId(rt.deps.random)}`,
    moduleCode: input.moduleCode,
    title: input.title.trim(),
    paused: false,
  };
  await writeRows(rt, (tx, at) => putDeck(tx, deck, null, at));
  rt.learning = { ...rt.learning, decks: [...rt.learning.decks, deck] };
  return deck.id;
}

export async function updateDeck(rt: Runtime, deckId: DeckId, patch: DeckPatch): Promise<void> {
  const deck = await writeRows(rt, async (tx, at) => {
    const decks = await storedDecks(tx);
    const position = decks.findIndex((d) => d.id === deckId);
    const current = decks[position];
    if (!current) return null;
    const changed: Deck = { ...current, ...patch, title: (patch.title ?? current.title).trim() || current.title };
    await putDeck(tx, changed, position, at);
    return changed;
  });
  if (deck) rt.learning = { ...rt.learning, decks: rt.learning.decks.map((d) => (d.id === deckId ? deck : d)) };
}

/** The deck and its notes go; their cards' history stays in the log and comes back if the notes are imported again. */
export async function removeDeck(rt: Runtime, deckId: DeckId): Promise<void> {
  await writeRows(rt, (tx, at) => deleteDeckWithNotes(tx, at, deckId));
  rt.learning = {
    ...rt.learning,
    decks: rt.learning.decks.filter((d) => d.id !== deckId),
    notes: rt.learning.notes.filter((n) => n.deckId !== deckId),
  };
}

/** A deck made in one tap and left without a card goes again; one with a card stays, also one another device just gave a card. */
export async function discardEmptyDeck(rt: Runtime, deckId: DeckId): Promise<void> {
  if (rt.learning.notes.some((n) => n.deckId === deckId) || !rt.learning.decks.some((d) => d.id === deckId)) return;
  const removed = await writeRows(rt, async (tx, at) => {
    if ((await storedNotes(tx)).some((n) => n.deckId === deckId)) return false;
    await deleteDeck(tx, deckId, at);
    return true;
  });
  if (removed) rt.learning = { ...rt.learning, decks: rt.learning.decks.filter((d) => d.id !== deckId) };
}

/** How many new cards "Noch 10 neue" frees at a time. */
export const MORE_NEW = 10;

export const moreNewCards = (rt: Runtime, facts: CardFacts, deckId?: DeckId): Promise<number> =>
  freeNewCards(rt, facts, deckId ? { kind: "deck", deckId } : { kind: "all" });

/** "Noch 10 neue": frees the next ten new cards a daily limit holds back today, in `scope`. Returns how many. */
export async function freeNewCards(rt: Runtime, facts: CardFacts, scope: StudyScope): Promise<number> {
  const now = rt.deps.clock.now();
  const options = currentOptions(rt.learning.options);
  const day = learningDay(now, options.dayStartHour);
  const index = cardIndex(rt.learning.decks, rt.learning.notes);
  const planOf = (of: StudyScope) => planFor(index, facts, rt.learning.reviews, rt.learning.extraNew, of, now, options);
  const plan = planOf(scope);
  const whole = scope.kind === "all" ? plan : planOf({ kind: "all" });
  const done = await writeRows(rt, async (tx, at) => {
    const stored = await storedExtraNew(tx);
    const { extra, freed } = moreNew(plan, stored.day === day ? stored : NO_EXTRA, MORE_NEW, whole);
    if (!freed) return null;
    const row = { ...extra, day };
    await putExtraNew(tx, row, at);
    return { row, freed };
  });
  if (!done) return 0;
  rt.learning = { ...rt.learning, extraNew: done.row };
  return done.freed;
}

/**
 * Options apply from now on (`withOptions`): cards keep their dates, the next ratings and today's plan use the new values. Read and
 * written in one transaction, from the versions as stored: another device's change a sync merged a moment ago stays, this one
 * after it.
 */
export async function setLearningOptions(rt: Runtime, patch: Partial<EditableOptions>): Promise<void> {
  const { clock } = rt.deps;
  const versions = await writeRows(rt, async (tx, at) => {
    const next = withOptions(await loadOptionVersions(tx), patch, clock.now(), await latestEventTime(tx));
    await putOptionVersions(tx, next, at);
    return next;
  });
  rt.learning = { ...rt.learning, options: versions };
}

const chapterOf = (chapter: string | null | undefined) => chapter?.trim() || null;

const nextPosition = (notes: readonly StoredNote[], deckId: DeckId) =>
  notes.filter((n) => n.deckId === deckId).reduce((max, n) => Math.max(max, n.position), -1) + 1;

export async function addNote(rt: Runtime, deckId: DeckId, input: NoteInput): Promise<void> {
  const { random } = rt.deps;
  const note = await writeRows(rt, async (tx, at) => {
    const taken = await allNoteIds(tx);
    const added: StoredNote = {
      id: newNoteId(random, (id) => taken.has(id)),
      deckId,
      kind: input.kind,
      front: input.front,
      back: input.back,
      chapter: chapterOf(input.chapter),
      position: nextPosition(await storedNotes(tx), deckId),
      sourceKey: null,
    };
    await putNote(tx, added, at);
    return added;
  });
  rt.learning = { ...rt.learning, notes: [...rt.learning.notes, note] };
}

/**
 * The edit and, with another `deckId`, the move there, in one write; the id stays, and with it the history of the note's cards. What
 * `input` leaves out stays as it is stored at that moment.
 */
export async function updateNote(
  rt: Runtime,
  noteId: string,
  input: Partial<NoteInput>,
  deckId?: DeckId,
): Promise<"saved" | "noDeck"> {
  const written = await writeRows(rt, async (tx, at) => {
    const notes = await storedNotes(tx);
    const current = notes.find((n) => n.id === noteId);
    if (!current) return "saved";
    const moves = deckId !== undefined && deckId !== current.deckId;
    if (moves && !(await storedDecks(tx)).some((d) => d.id === deckId)) return "noDeck";
    // Same id: the note's cards keep their history; a card the edit removes keeps its log for when it returns.
    const changed: StoredNote = {
      ...current,
      kind: input.kind ?? current.kind,
      front: input.front ?? current.front,
      back: input.back ?? current.back,
      chapter: input.chapter === undefined ? current.chapter : chapterOf(input.chapter),
      ...(moves ? { deckId, position: nextPosition(notes, deckId) } : {}),
    };
    await putNote(tx, changed, at);
    return changed;
  });
  if (typeof written === "string") return written;
  rt.learning = { ...rt.learning, notes: rt.learning.notes.map((n) => (n.id === noteId ? written : n)) };
  return "saved";
}

export async function removeNote(rt: Runtime, noteId: string): Promise<void> {
  await writeRows(rt, (tx, at) => deleteNote(tx, noteId, at));
  rt.learning = { ...rt.learning, notes: rt.learning.notes.filter((n) => n.id !== noteId) };
}

/**
 * "Rückgängig" after Löschen: the note comes back as it was, with the same id, so its cards keep their review history. A card
 * added since may hold its place: then it goes last, so no two share one. Nothing comes back into a deck deleted meanwhile.
 */
export async function restoreNote(rt: Runtime, noteId: string): Promise<void> {
  const note = await writeRows(rt, async (tx, at) => {
    const deleted = await deletedNote(tx, noteId);
    if (!deleted || !(await storedDecks(tx)).some((d) => d.id === deleted.deckId)) return null;
    const notes = await storedNotes(tx);
    const taken = notes.some((n) => n.deckId === deleted.deckId && n.position === deleted.position);
    const restored = taken ? { ...deleted, position: nextPosition(notes, deleted.deckId) } : deleted;
    await putNote(tx, restored, at);
    return restored;
  });
  if (note) rt.learning = { ...rt.learning, notes: [...rt.learning.notes.filter((n) => n.id !== noteId), note] };
}

const lines = (text: string) => text.split(/\r\n|\r|\n/).filter((line) => line.trim() !== "");

/** Anki's header lines, or tabs on most lines: a TSV export rather than the card form. */
export function looksLikeTsv(text: string): boolean {
  if (/^#(separator|html|guid column|notetype column|deck column|tags column):/im.test(text)) return true;
  const filled = lines(text);
  return filled.length > 0 && filled.filter((line) => line.includes("\t")).length * 2 >= filled.length;
}

function parseImport(text: string): { notes: ImportNote[]; warnings: { line: number; reason: string }[] } {
  if (looksLikeTsv(text)) {
    const parsed = parseTsv(text);
    return { notes: parsed.notes, warnings: parsed.warnings.map((w) => ({ line: w.line, reason: w.code })) };
  }
  const parsed = parseCardText(text);
  // A semicolon in every row: a German CSV, as Excel saves it, unless the card form finds its cards. One "::" inside a field makes
  // a card of the whole table; it shows by the semicolon left in the question and by most rows being no card.
  if (isSeparated(text, ";") && (!parsed.notes.length || isTable(text, ";"))) {
    const list = parseTsv(text, ";");
    if (
      list.notes.length &&
      list.notes.length >= 2 * parsed.notes.length &&
      parsed.notes.every((note) => note.front.includes(";"))
    )
      return { notes: list.notes, warnings: list.warnings.map((w) => ({ line: w.line, reason: w.code })) };
  }
  return { notes: parsed.notes, warnings: parsed.warnings.map((w) => ({ line: w.line, reason: w.code })) };
}

/** The import's plan against the deck's notes: `notes` and `owners` (every note id ever used) as the caller read them. */
function importPlan(
  random: () => number,
  deckId: DeckId,
  incoming: readonly ImportNote[],
  notes: readonly StoredNote[],
  owners: ReadonlyMap<string, string>,
) {
  const existing: ExistingNote[] = notes
    .filter((n) => n.deckId === deckId)
    .map((n) => ({
      id: n.id,
      kind: n.kind,
      front: n.front,
      back: n.back,
      chapter: n.chapter,
      position: n.position,
      sourceKey: n.sourceKey,
    }));
  const issued = new Set<string>();
  const newId = () => {
    const id = newNoteId(random, (candidate) => owners.has(candidate) || issued.has(candidate));
    issued.add(id);
    return id;
  };
  // A live note of another deck keeps its id; a deleted note's id comes back with its history (a deck deleted and imported again).
  const liveOwner = new Map(notes.map((n) => [n.id, n.deckId]));
  return planImport(existing, [...incoming], newId, (id) => liveOwner.has(id) && liveOwner.get(id) !== deckId);
}

export async function previewImport(rt: Runtime, deckId: DeckId, text: string): Promise<ImportPreview> {
  const { notes: incoming, warnings } = parseImport(text);
  const { random } = rt.deps;
  const plan = importPlan(random, deckId, incoming, rt.learning.notes, await allNoteIds(rt.db));
  let applied = false;
  return {
    added: plan.add.length,
    updated: plan.update.length,
    unchanged: plan.unchanged,
    warnings,
    async apply() {
      if (applied) return;
      applied = true;
      // Planned again from the notes as stored: a note another device changed since the preview isn't written back as it was.
      const written = await writeRows(rt, async (tx, at) => {
        const again = importPlan(random, deckId, incoming, await storedNotes(tx), await allNoteIds(tx));
        const notes: StoredNote[] = [...again.add, ...again.update].map((draft) => ({ ...draft, deckId }));
        for (const note of notes) await putNote(tx, note, at);
        return notes;
      }).catch((error: unknown) => {
        // Rolled back: the student may tap again.
        applied = false;
        throw error;
      });
      const ids = new Set(written.map((n) => n.id));
      rt.learning = { ...rt.learning, notes: [...rt.learning.notes.filter((n) => !ids.has(n.id)), ...written] };
      for (const session of rt.sync.learningSessions) void session.refresh().catch(() => undefined);
      rt.changed();
    },
  };
}
