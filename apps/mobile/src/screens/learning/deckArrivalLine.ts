/**
 * The words of the line atop Karteikarten for decks an assistant sent that came in on their own (`DeckArrivalsLine`,
 * docs/screens.md › Karteikarten): who sent them, then what came, as one meta line, and the toast after Rückgängig.
 */
import { shownArrivals, type DeckArrival } from "../../state/deckArrivals";
import { count, joinParts, plural } from "../../ui/text";
import { fromTitle, type AssistantLine } from "./assistantLine";

/** The line for the records still shown at `now`; null when there are none. `decks`: the ids of the student's decks now. */
export function deckArrivalLine(
  records: readonly DeckArrival[],
  now: number,
  decks: ReadonlySet<string>,
): AssistantLine | null {
  const shown = shownArrivals(records, now);
  if (!shown.length) return null;
  const opened = shown.filter((record) => record.deckId !== null);
  const broken = shown.length - opened.length;
  const brokenText = `${plural(broken, "ließ", "ließen")} sich nicht öffnen`;
  if (!opened.length) {
    return {
      title: `${plural(broken, "Ein Stapel", count(broken, "Stapel", "Stapel"))} deines Assistenten ${brokenText}.`,
      meta: "",
      undoable: false,
    };
  }
  const [only] = opened;
  const cards = opened.reduce((sum, record) => sum + record.cards, 0);
  const meta = joinParts(
    opened.length === 1 && only?.title
      ? `neuer Stapel „${only.title}“`
      : count(opened.length, "neuer Stapel", "neue Stapel"),
    count(cards, "Karte", "Karten"),
    broken ? `${count(broken, "Stapel", "Stapel")} ${brokenText}` : null,
  );
  return {
    title: fromTitle(shown.map((record) => record.from)),
    meta,
    undoable: opened.some((record) => decks.has(record.deckId ?? "")),
  };
}

/** The toast after Rückgängig: how many decks went; none when the student had deleted them already. */
export function arrivalUndoToast(removed: number): string {
  return removed
    ? `${plural(removed, "Stapel", count(removed, "Stapel", "Stapel"))} entfernt.`
    : "Nichts entfernt. Den Stapel gibt es schon nicht mehr.";
}
