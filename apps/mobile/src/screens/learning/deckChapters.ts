/**
 * A deck's cards by chapter, in the order each chapter first appears; "" for the cards without one. Grouped once per list: each
 * chapter filtering the whole deck again was quadratic in a deck of a few thousand cards.
 */
export function deckChapters<N extends { chapter?: string | null | undefined }>(
  notes: readonly N[],
): { chapter: string; notes: N[] }[] {
  const groups = new Map<string, N[]>();
  for (const note of notes) {
    const key = note.chapter ?? "";
    const group = groups.get(key);
    if (group) group.push(note);
    else groups.set(key, [note]);
  }
  return [...groups].map(([chapter, list]) => ({ chapter, notes: list }));
}
