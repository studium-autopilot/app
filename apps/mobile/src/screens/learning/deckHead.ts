import type { DeckRow } from "../../state/learning";
import { capsHeadBeside, cardsForToday, count, joinParts, keepParts } from "../../ui/text";

/** The head of a deck page's first card: its caps label and the line of counts. */
export interface DeckHead {
  /** "3 Karten für heute", "Gelernt", "Für heute fertig" or "Pausiert". */
  label: string;
  /** "14 Karten · 7 gelernt · 2 schwierig · 10 neue warten", the parts that apply. */
  counts: string;
  /** The counts share the label's line; false: they go under it. */
  beside: boolean;
}

/** Where the head is drawn: the card's inner width (null before it was measured) and both texts' sizes in points as drawn. */
export interface DeckHeadRoom {
  room: number | null;
  labelSize: number;
  metaSize: number;
}

/**
 * `leeches`: the deck's difficult cards (`learning.stats(deckId).leeches`). The counts share the label's line while both fit on
 * it: at large text on a 320-pt phone "14 Karten ·" ran past the card's edge beside "3 Karten für heute", which keeps its words
 * together, so there they go under the label (`capsHeadBeside`, as Heute's semester strip decides).
 */
export function deckHead(row: DeckRow, leeches: number, fit: DeckHeadRoom): DeckHead {
  const today = row.dueCount + row.learningCount + row.newCount;
  const label = row.deck.paused
    ? "Pausiert"
    : today
      ? cardsForToday(today)
      : row.stage === "learnt"
        ? "Gelernt"
        : "Für heute fertig";
  const counts = keepParts(
    joinParts(
      count(row.cardCount, "Karte", "Karten"),
      row.stage === "learning" && row.learntCount ? `${row.learntCount} gelernt` : null,
      leeches ? `${leeches} schwierig` : null,
      row.heldBack ? `${row.heldBack} neue warten` : null,
    ),
  );
  const beside =
    fit.room === null ||
    capsHeadBeside({ label, meta: counts, room: fit.room, labelSize: fit.labelSize, metaSize: fit.metaSize });
  return { label, counts, beside };
}
