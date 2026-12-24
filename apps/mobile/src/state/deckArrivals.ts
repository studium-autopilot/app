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
  /** The stamp its rows were written with, so that a later one is the student's change; absent in records from before 24.12.2026. */
  at?: number;
  /** The deck it became; null when it didn't open with this device's key, so nothing was added. */
  deckId: DeckId | null;
  /** Its title and cards as it arrived; null and 0 for one that didn't open. */
  title: string | null;
  cards: number;
}

/**
 * How long a record shows and can be undone, unless OK or Rückgängig ends it first: the consent promises 7 days, however many
 * decks came. Nothing else bounds the records: the server takes 20 decks a day from a link's assistants
 * (`DECKS_PER_DAY` in packages/connector), so 7 days hold about 160 of a few hundred bytes.
 */
export const DECK_ARRIVAL_DAYS = 7;

const DAY_MS = 86_400_000;

/** The records still shown: of the last 7 days, newest first. */
export const shownArrivals = (records: readonly DeckArrival[], now: number): DeckArrival[] =>
  [...records]
    .filter((record) => now - record.arrivedAt < DECK_ARRIVAL_DAYS * DAY_MS)
    .sort((a, b) => b.arrivedAt - a.arrivedAt);

/** What Rückgängig would take that the student has worked with: asked before anything goes. */
export interface ArrivalsQuestion {
  /** The records it is about: a deck that arrives while the question is open isn't among them. */
  ids: readonly string[];
  /** The decks that would go, all of them; `title` when it is one. */
  decks: number;
  title: string | null;
  /** Those with a rated card, and those the student changed. */
  learnt: number;
  changed: number;
}

/** `ask`: nothing went yet; `removed`: how many decks did. */
export type ArrivalsUndo = { kind: "ask"; question: ArrivalsQuestion } | { kind: "done"; removed: number };

export interface DeckArrivalActions {
  /**
   * Rückgängig: every deck of `shown`, the ids of the records the line shows, that is still there goes, with its notes. With one the
   * student learnt with or changed it asks first, unless they `agreed` to the question about these.
   */
  undoDeckArrivals(shown: readonly string[], agreed?: boolean): Promise<ArrivalsUndo>;
  /** OK: the records the line shows go; the decks stay. */
  dismissDeckArrivals(shown: readonly string[]): Promise<void>;
}
