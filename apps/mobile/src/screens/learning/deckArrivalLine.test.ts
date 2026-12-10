import { describe, expect, it } from "vitest";
import type { DeckArrival } from "../../state/deckArrivals";
import { arrivalUndoToast, deckArrivalLine } from "./deckArrivalLine";

const NOW = Date.UTC(2026, 10, 25, 11, 0);
const DAY = 86_400_000;
const claude = { client: "claude.ai", kind: "web" as const };
const arrival = (patch: Partial<DeckArrival> = {}): DeckArrival => ({
  id: "deck-1",
  from: claude,
  sent: NOW - 60_000,
  arrivedAt: NOW,
  deckId: "deck-a",
  title: "E101 Kapitel 1",
  cards: 62,
  ...patch,
});

describe("the deck line atop Karteikarten", () => {
  it("names one deck by its title and cards, with Rückgängig while the deck is there", () => {
    expect(deckArrivalLine([arrival()], NOW, new Set(["deck-a"]))).toEqual({
      title: "Von deinem Assistenten (claude.ai)",
      meta: "neuer Stapel „E101 Kapitel 1“ · 62 Karten",
      undoable: true,
    });
    expect(deckArrivalLine([arrival()], NOW, new Set())?.undoable).toBe(false);
  });

  it("counts several, names each sender, and says what didn't open", () => {
    const line = deckArrivalLine(
      [arrival(), arrival({ id: "deck-2", deckId: "deck-b", cards: 1, from: { client: "chatgpt.com", kind: "web" } }), arrival({ id: "deck-3", deckId: null, title: null, cards: 0 })],
      NOW,
      new Set(["deck-a", "deck-b"]),
    );
    expect(line).toEqual({ title: "Von claude.ai und chatgpt.com", meta: "2 neue Stapel · 63 Karten · 1 Stapel ließ sich nicht öffnen", undoable: true });
  });

  it("says only that a deck didn't open when none did, and nothing after 7 days", () => {
    expect(deckArrivalLine([arrival({ deckId: null, title: null, cards: 0 })], NOW, new Set())).toEqual({
      title: "Ein Stapel deines Assistenten ließ sich nicht öffnen.",
      meta: "",
      undoable: false,
    });
    expect(deckArrivalLine([arrival({ arrivedAt: NOW - 7 * DAY })], NOW, new Set(["deck-a"]))).toBeNull();
  });

  it("tells what Rückgängig removed", () => {
    expect(arrivalUndoToast(1)).toBe("Stapel entfernt.");
    expect(arrivalUndoToast(2)).toBe("2 Stapel entfernt.");
    expect(arrivalUndoToast(0)).toBe("Nichts entfernt. Den Stapel gibt es schon nicht mehr.");
  });
});
