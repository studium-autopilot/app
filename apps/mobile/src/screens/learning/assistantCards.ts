/**
 * What an assistant did to the student's cards, as parts of the line „Von deinem Assistenten …“ (`assistantLine.ts`): how many cards
 * are new, changed and deleted and in which deck, each once however many changes touched it, then a deck's new name or module, and
 * what the changes left alone.
 */
import type { AssistantChange, ChangedCards } from "../../state/assistantChanges";
import { count, plural } from "../../ui/text";

/** `records`: those shown, newest first. */
export function cardParts(records: readonly AssistantChange[]): (string | null)[] {
  const changes = records.flatMap((record) => record.cards ?? []);
  const sum = (of: (record: AssistantChange) => number | undefined) =>
    records.reduce((total, record) => total + (of(record) ?? 0), 0);
  const gone = sum((record) => record.cardsGone);
  const kept = sum((record) => record.cardsKept);
  return [
    changedLine(changes),
    ...renames(changes),
    gone ? `${count(gone, "Karte", "Karten")} gab es schon nicht mehr` : null,
    kept
      ? `${count(kept, "Karte", "Karten")} hattest du seitdem selbst geändert, ${plural(kept, "sie bleibt", "sie bleiben")}`
      : null,
  ];
}

/** „3 Karten neu, 2 geändert, 1 gelöscht in „Mathe““; null when no card changed. */
function changedLine(changes: readonly ChangedCards[]): string | null {
  const added = new Set(changes.flatMap((change) => change.added));
  const removed = new Set(changes.flatMap((change) => change.removed));
  const rewritten = new Set(changes.flatMap((change) => change.rewritten.map((note) => note.id)));
  // A card counts as what is left of it: a new one written again is new, one deleted later is deleted, a new one deleted is nothing.
  const kinds: [number, string][] = [
    [[...added].filter((id) => !removed.has(id)).length, "neu"],
    [[...rewritten].filter((id) => !added.has(id) && !removed.has(id)).length, "geändert"],
    [[...removed].filter((id) => !added.has(id)).length, "gelöscht"],
  ];
  const said = kinds.filter(([n]) => n > 0);
  if (!said.length) return null;
  const what = said.map(([n, did], i) => `${i ? n : count(n, "Karte", "Karten")} ${did}`).join(", ");
  const decks = new Map(
    changes
      .filter((change) => change.added.length || change.rewritten.length || change.removed.length)
      .map((change) => [change.deckId, change]),
  );
  const [only] = decks.values();
  return decks.size === 1 && only
    ? `${what} in „${nameNow(changes, only.deckId)}“`
    : `${what} in ${count(decks.size, "Stapel", "Stapeln")}`;
}

/** A deck's name after the newest change to it. */
const nameNow = (changes: readonly ChangedCards[], deckId: string) =>
  changes.find((change) => change.deckId === deckId)?.title ?? "";

/** Each deck whose name or module changed, from before the oldest change to after the newest. */
function renames(changes: readonly ChangedCards[]): string[] {
  const decks = new Map<string, { before: { title: string; moduleCode: string | null }; after: ChangedCards }>();
  for (const change of changes) {
    if (!change.deckBefore) continue;
    decks.set(change.deckId, { before: change.deckBefore, after: decks.get(change.deckId)?.after ?? change });
  }
  return [...decks.values()].flatMap(({ before, after }) => [
    ...(before.title !== after.title ? [`„${before.title}“ heißt jetzt „${after.title}“`] : []),
    ...(before.moduleCode !== after.moduleCode && after.moduleCode !== null
      ? [`„${after.title}“ gehört jetzt zu ${after.moduleCode}`]
      : []),
  ]);
}
