/**
 * Cuts one deck's notes, in the order given, into segments of at most `AGENT_CARDS_SEGMENT_BYTES` of JSON:
 *   {"v":1,"deck":"<id>","chapters":["…"],"notes":[[id, rank, kind, front, back, chapter, cards], …]}
 * `kind` 0 basic, 1 reversed, 2 cloze; `chapter` is 1 + its place in the segment's `chapters`, 0 for none; `cards` holds one
 * state tuple per card in `cardsOfNote` order. A note drops trailing defaults: `cards` when all its cards are 0, then a 0 chapter.
 * Sizes are counted as the pieces are made, so the cut is one pass; a note too large for a segment of its own is reported, not cut.
 */
import type { Note, NoteId, NoteKind } from "../learning/cards";
import type { StateTuple } from "./stateTuple";
import { AGENT_CARDS_SEGMENT_BYTES, AGENT_CARDS_VERSION, type AgentCardsSegmentInfo } from "./types";
import { utf8Length } from "../text";

const KIND_CODE: Readonly<Record<NoteKind, number>> = { basic: 0, reversed: 1, cloze: 2 };

/** A note ready to be placed, with its cards' tuples and what it adds to a segment's counts. */
export interface NoteEntry {
  note: Pick<Note, "id" | "kind" | "front" | "back" | "chapter">;
  rank: number;
  cards: readonly StateTuple[];
  counts: { cards: number; new: number; lapsed: number; leech: number };
  earliestDue: number | null;
}

export interface CutDeck {
  segments: { json: string; info: Omit<AgentCardsSegmentInfo, "deck"> }[];
  tooLarge: NoteId[];
}

function noteTuple(entry: NoteEntry, chapter: number): unknown[] {
  const { note } = entry;
  const tuple: unknown[] = [note.id, entry.rank, KIND_CODE[note.kind], note.front, note.back, chapter, entry.cards];
  if (entry.cards.every((card) => card === 0)) tuple.pop();
  if (tuple.length === 6 && chapter === 0) tuple.pop();
  return tuple;
}

const emptyInfo = (): Omit<AgentCardsSegmentInfo, "deck"> => ({
  notes: 0,
  cards: 0,
  new: 0,
  lapsed: 0,
  leech: 0,
  earliestDue: null,
});

export function cutDeck(deckId: string, entries: readonly NoteEntry[], cap = AGENT_CARDS_SEGMENT_BYTES): CutDeck {
  const head = `{"v":${AGENT_CARDS_VERSION},"deck":${JSON.stringify(deckId)},"chapters":[`;
  const middle = `],"notes":[`;
  const tail = "]}";
  const fixed = utf8Length(head) + middle.length + tail.length;
  const out: CutDeck = { segments: [], tooLarge: [] };

  let chapters = new Map<string, number>();
  let chapterParts: string[] = [];
  let noteParts: string[] = [];
  let bytes = fixed;
  let info = emptyInfo();

  const close = () => {
    out.segments.push({ json: head + chapterParts.join(",") + middle + noteParts.join(",") + tail, info });
    chapters = new Map();
    chapterParts = [];
    noteParts = [];
    bytes = fixed;
    info = emptyInfo();
  };

  const add = (entry: NoteEntry): boolean => {
    const chapter = entry.note.chapter;
    let index = 0;
    let chapterPart: string | null = null;
    let extra = 0;
    if (chapter !== null) {
      const known = chapters.get(chapter);
      if (known !== undefined) index = known;
      else {
        index = chapterParts.length + 1;
        chapterPart = JSON.stringify(chapter);
        extra += utf8Length(chapterPart) + (chapterParts.length ? 1 : 0);
      }
    }
    const part = JSON.stringify(noteTuple(entry, index));
    extra += utf8Length(part) + (noteParts.length ? 1 : 0);
    if (bytes + extra > cap) return false;
    if (chapterPart !== null && chapter !== null) {
      chapters.set(chapter, index);
      chapterParts.push(chapterPart);
    }
    noteParts.push(part);
    bytes += extra;
    info.notes++;
    info.cards += entry.counts.cards;
    info.new += entry.counts.new;
    info.lapsed += entry.counts.lapsed;
    info.leech += entry.counts.leech;
    if (entry.earliestDue !== null && (info.earliestDue === null || entry.earliestDue < info.earliestDue))
      info.earliestDue = entry.earliestDue;
    return true;
  };

  /** Whether the note fits a segment of its own; asked only when it doesn't fit the current one. */
  const fitsAlone = (entry: NoteEntry): boolean => {
    const chapter = entry.note.chapter;
    const chapterBytes = chapter !== null ? utf8Length(JSON.stringify(chapter)) : 0;
    return fixed + chapterBytes + utf8Length(JSON.stringify(noteTuple(entry, chapter !== null ? 1 : 0))) <= cap;
  };

  for (const entry of entries) {
    if (add(entry)) continue;
    if (!fitsAlone(entry)) {
      out.tooLarge.push(entry.note.id);
      continue;
    }
    close();
    add(entry);
  }
  if (noteParts.length) close();
  return out;
}
