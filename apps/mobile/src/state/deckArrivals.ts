/**
 * A deck a linked assistant sent that the app added on its own (consent 4, `services/connector/deckArrivals.ts`), as the line atop
 * Karteikarten shows it („Neu von deinem Assistenten …“), and what the student can do about it: Rückgängig removes the deck, OK
 * keeps it. A record is a device value of its own, as a Lernplan change's is (`assistantChanges.ts`): it outlives Trennen and a link
 * the server forgot, since the deck is the student's by then.
 */
import type { ClientKind } from "@studium-autopilot/connector/client";
import type { DeckId } from "@studium-autopilot/core";

export interface DeckArrival {
  /** The sent deck's id on the server. */
  id: string;
  /** The connection that sent it, as the listing named it when it arrived; null when it no longer did. */
  from: { client: string; kind: ClientKind } | null;
  sent: number;
  arrivedAt: number;
  /** The deck it became; null when it didn't open with this device's key, so nothing was added. */
  deckId: DeckId | null;
  /** Its title and cards as it arrived; null and 0 for one that didn't open. */
  title: string | null;
  cards: number;
}

/** How long a record shows and can be undone, unless OK or Rückgängig ends it first; the consent and the privacy policy say 7 days. */
export const DECK_ARRIVAL_DAYS = 7;
/** Records kept at most, newest first. */
export const MAX_DECK_ARRIVALS = 10;

const DAY_MS = 86_400_000;

/** The records still shown: of the last 7 days, newest first, at most 10. */
export const shownArrivals = (records: readonly DeckArrival[], now: number): DeckArrival[] =>
  [...records]
    .filter((record) => now - record.arrivedAt < DECK_ARRIVAL_DAYS * DAY_MS)
    .sort((a, b) => b.arrivedAt - a.arrivedAt)
    .slice(0, MAX_DECK_ARRIVALS);

export interface DeckArrivalActions {
  /** Rückgängig: every deck the line shows that is still there goes, with its notes; resolves how many went. */
  undoDeckArrivals(): Promise<number>;
  /** OK: the line goes; the decks stay. */
  dismissDeckArrivals(): Promise<void>;
}
