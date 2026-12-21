/**
 * The decks an assistant sent as the screens see them (`ConnectorSnapshot.decks`): the ones offered, with their connection and,
 * once opened in memory, what they hold. A deck opened once keeps its content object, so the rows only change when a deck does.
 */
import { deckNotes, type DeckPayload } from "@studium-autopilot/connector/client";
import { cardsOfNote } from "@studium-autopilot/core";
import type { ConnectorValues } from "../../data/deviceRepo";
import type { SentDeckContent, SentDeckRow } from "../../state/connector";
import { offeredDecks, type HeldDeck } from "./decks";

const contents = new WeakMap<DeckPayload, SentDeckContent>();

function contentOf(deck: DeckPayload): SentDeckContent {
  const known = contents.get(deck);
  if (known) return known;
  const notes = deckNotes(deck);
  const cards = notes.reduce(
    (sum, note) => sum + cardsOfNote({ id: "", kind: note.kind, front: note.front }).length,
    0,
  );
  const content: SentDeckContent = {
    title: deck.title,
    module: deck.module,
    notes,
    cards,
    lines: deck.lines.map(([line, code]) => ({ line, code })),
  };
  contents.set(deck, content);
  return content;
}

export function sentDeckRows(
  values: Pick<ConnectorValues, "decks" | "decksDone" | "connections">,
  held: ReadonlyMap<string, HeldDeck>,
): SentDeckRow[] {
  return offeredDecks(values).map((entry) => {
    const deck = held.get(entry.id);
    return {
      id: entry.id,
      connection: values.connections.find((connection) => connection.id === entry.connection) ?? null,
      sent: entry.sent,
      expires: entry.expires,
      opened: deck === undefined ? null : deck.kind === "open" ? contentOf(deck.deck) : "broken",
    };
  });
}
