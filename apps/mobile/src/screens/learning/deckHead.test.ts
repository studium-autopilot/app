import { describe, expect, it } from "vitest";
import type { DeckRow } from "../../state/learning";
import { keepParts } from "../../ui/format";
import { layoutFor } from "../../ui/layout";
import { deckHead } from "./deckHead";

/** S100 of the demo: 14 cards, 7 of them learnt, 3 for today. */
const row = (extra: Partial<DeckRow> = {}): DeckRow => ({
  deck: { id: "deck-s100", moduleCode: "S100", title: "Mathe", paused: false },
  cardCount: 14,
  newCount: 0,
  dueCount: 3,
  learningCount: 0,
  heldBack: 0,
  stage: "learning",
  learntCount: 7,
  ...extra,
});

/** The card's inner width on a phone `width` points wide: two page margins, two card paddings and the frame. */
function room(width: number, fontScale: number): number {
  const { margin, pad } = layoutFor(width, fontScale);
  return width - 2 * margin - 2 * pad - 1;
}
/** Caps stop growing at 1.4×, meta lines at 2× (`Txt`'s limits). */
const at = (width: number, fontScale: number) => ({ room: room(width, fontScale), labelSize: 11 * Math.min(1.4, fontScale), metaSize: 13 * Math.min(2, fontScale) });

describe("deckHead", () => {
  it("names the cards for today and counts the deck's cards and learnt ones", () => {
    expect(deckHead(row(), 0, at(393, 1))).toMatchObject({ label: "3 Karten für heute", counts: keepParts("14 Karten · 7 gelernt") });
    expect(deckHead(row({ dueCount: 0, stage: "learnt", learntCount: 14 }), 2, at(393, 1))).toMatchObject({ label: "Gelernt", counts: keepParts("14 Karten · 2 schwierig") });
    expect(deckHead(row({ deck: { id: "d", moduleCode: null, title: "x", paused: true }, heldBack: 10 }), 0, at(393, 1))).toMatchObject({ label: "Pausiert", counts: keepParts("14 Karten · 7 gelernt · 10 neue warten") });
  });

  it("keeps the counts beside the label at the default text size on a 393-pt iPhone", () => {
    expect(deckHead(row(), 0, at(393, 1)).beside).toBe(true);
  });

  it("puts the counts under the label at twice the text size on a 320-pt phone, where they ran past the card's edge", () => {
    expect(deckHead(row(), 0, at(320, 2)).beside).toBe(false);
  });

  it("draws them beside the label until the card was measured", () => {
    expect(deckHead(row(), 0, { ...at(320, 2), room: null }).beside).toBe(true);
  });
});
