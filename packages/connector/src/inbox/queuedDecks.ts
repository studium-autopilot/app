/**
 * New decks for an app that takes them among its plan changes (`CARDS_HEADER`): `send_flashcards` writes to the same queue as
 * `update_flashcards` and the Lernplan's tools, so several decks wait side by side and everything applies in the order it was sent.
 * An app before that keeps the inbox with its one deck (`deckStore.ts`).
 */
import type { DeckSend, DeckSender, PlanWriter } from "../store";

export const queuedDecks = (plan: PlanWriter): DeckSender => ({
  async send(newDeck): Promise<DeckSend> {
    const written = await plan.write({ v: 1, newDeck });
    return written.kind === "queued" || written.kind === "unchanged"
      ? { kind: written.kind, id: written.id, expiresAt: written.expiresAt }
      : written;
  },
});
