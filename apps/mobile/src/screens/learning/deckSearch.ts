/**
 * Finding cards in a deck: every word of the search in the question, the answer or the chapter, formulas as the rows write them.
 */
import { clozePlain, plainRichText, type Note } from "@studium-autopilot/core";

/** From this many cards on, a deck has the search. */
const SEARCH_FROM = 12;
/** While something is searched the field stays, also when a sync takes cards away: it is the way back to all of them. */
export const hasSearch = (cards: number, query: string) => cards >= SEARCH_FROM || query !== "";

type Searched = Pick<Note, "front" | "back" | "chapter">;

export function matchingNotes<N extends Searched>(notes: readonly N[], query: string): readonly N[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return notes;
  return notes.filter((note) => {
    const text =
      `${plainRichText(clozePlain(note.front))}\n${plainRichText(note.back)}\n${note.chapter ?? ""}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

/** The first `most` cards of the chapters, in order; a chapter with none left goes. */
export function firstCards<N>(
  chapters: readonly { chapter: string; notes: readonly N[] }[],
  most: number,
): { chapter: string; notes: readonly N[] }[] {
  let left = most;
  return chapters.flatMap(({ chapter, notes }) => {
    const shown = notes.slice(0, Math.max(0, left));
    left -= shown.length;
    return shown.length ? [{ chapter, notes: shown }] : [];
  });
}
