/**
 * Importing into a deck that already has notes: each incoming note is matched to an existing note by id, then by source key
 * (Anki guid), then by its question text; a match updates the note in place and keeps its id, so the cards keep their learning
 * history. Unmatched notes are added. Existing notes the import doesn't mention are never deleted. The plan is pure data: the
 * app shows it as the import preview and applies it in one transaction.
 */
import { cleanLine } from "../text";
import { NOTE_ID, type Note, type NoteId, type NoteKind } from "./cards";
import { clozePlain } from "./cloze";

export interface ImportNote {
  kind: NoteKind;
  front: string;
  back: string;
  id: string | null;
  sourceKey?: string | null;
  chapter: string | null;
  /** The source says every note's chapter: null is "none", where others just don't know it. */
  chapterStated?: boolean;
}

export type ExistingNote = Pick<Note, "id" | "kind" | "front" | "back" | "chapter" | "position"> & {
  sourceKey: string | null;
};

export interface NoteDraft {
  id: NoteId;
  kind: NoteKind;
  front: string;
  back: string;
  chapter: string | null;
  sourceKey: string | null;
  position: number;
}

export interface ImportPlan {
  add: NoteDraft[];
  /** Existing notes the import changes. They keep their id; a card an update removes keeps its history in the log. */
  update: NoteDraft[];
  /** Existing notes the import contains unchanged. */
  unchanged: number;
}

/** Two notes with this in common ask the same question. */
export const questionKey = (front: string) => cleanLine(clozePlain(front)).toLowerCase();

/**
 * @param newId returns an unused note id (see `newNoteId`)
 * @param idTakenElsewhere true when an id already belongs to a note in another deck
 */
export function planImport(
  existing: readonly ExistingNote[],
  incoming: readonly ImportNote[],
  newId: () => NoteId,
  idTakenElsewhere: (id: string) => boolean = () => false,
): ImportPlan {
  const plan: ImportPlan = { add: [], update: [], unchanged: 0 };
  const byId = new Map(existing.map((n) => [n.id, n]));
  const bySource = new Map(existing.filter((n) => n.sourceKey).map((n) => [n.sourceKey as string, n]));
  const byQuestion = new Map<string, ExistingNote[]>();
  for (const note of existing) {
    const key = questionKey(note.front);
    byQuestion.set(key, [...(byQuestion.get(key) ?? []), note]);
  }
  const matched = new Set<NoteId>();
  const usedIds = new Set<NoteId>();
  let position = existing.reduce((max, n) => Math.max(max, n.position), -1);

  const take = (note: ExistingNote | undefined) => (note && !matched.has(note.id) ? note : undefined);
  for (const note of incoming) {
    const id = note.id && NOTE_ID.test(note.id) ? note.id : null;
    let target = id ? take(byId.get(id)) : undefined;
    if (!target && note.sourceKey) target = take(bySource.get(note.sourceKey));
    if (!target && !(id && byId.has(id)))
      target = (byQuestion.get(questionKey(note.front)) ?? []).find((n) => !matched.has(n.id));
    if (target) {
      matched.add(target.id);
      const after: NoteDraft = {
        id: target.id,
        kind: note.kind,
        front: note.front,
        back: note.back,
        chapter: note.chapterStated ? note.chapter : (note.chapter ?? target.chapter),
        // Found by its own id it needs no other key.
        sourceKey: target.id === id ? target.sourceKey : (note.sourceKey ?? target.sourceKey),
        position: target.position,
      };
      const same =
        after.kind === target.kind &&
        after.front === target.front &&
        after.back === target.back &&
        after.chapter === target.chapter;
      if (same && after.sourceKey === target.sourceKey) plan.unchanged++;
      else plan.update.push(after);
      continue;
    }
    // An id another deck owns stays there; this note gets a new one.
    const draftId = id && !byId.has(id) && !usedIds.has(id) && !idTakenElsewhere(id) ? id : null;
    let finalId = draftId ?? newId();
    while (!draftId && (byId.has(finalId) || usedIds.has(finalId))) finalId = newId();
    usedIds.add(finalId);
    position++;
    plan.add.push({
      id: finalId,
      kind: note.kind,
      front: note.front,
      back: note.back,
      chapter: note.chapter,
      sourceKey: note.sourceKey ?? null,
      position,
    });
  }
  return plan;
}
