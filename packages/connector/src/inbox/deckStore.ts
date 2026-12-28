/**
 * The inbox as a grant's access token opens it (`Access.deck`): K and the grant in its closure, so `send_flashcards` seals under K
 * without the snapshot ever being opened. One deck waits per link; only the grant that sent it may replace it; a resend of the same
 * notes writes nothing; 20 sends a Berlin day per link; 14 days. The store checks each of these again in the statement that
 * writes, so requests at once can't pass them (docs/connector.md). A send never opens the waiting deck: it compares the
 * stored digest and names the separately sealed title (`deckCheck.ts`).
 */
import { addDays, berlinToday, berlinToUtc, type Clock } from "@studium-autopilot/core";
import type { Platform } from "../crypto";
import { randomId } from "../keys";
import type { DeckSend, DeckSender, InboxState, InboxStore, WaitingDeck } from "../store";
import { DECK_OVERHEAD, MAX_SEALED_DECK_BYTES, packDeck, sealPacked } from "./deckBlob";
import { deckDigest, openTitle, sameDigest, sealTitle } from "./deckCheck";
import { DECK_DAYS } from "./deckPayload";

export const DECKS_PER_DAY = 20;
const DAY_MS = 86_400_000;
/** A refused write is tried once more on what the store holds then; a second refusal with no reason answers `busy`. */
const ATTEMPTS = 2;

export interface DeckSenderDeps {
  inbox: InboxStore;
  platform: Platform;
  clock: Clock;
  /** K, unwrapped under the request's access token. */
  key: Uint8Array;
  linkId: string;
  grantId: string;
}

export function deckSender(deps: DeckSenderDeps): DeckSender {
  const { inbox, platform, clock, key, linkId, grantId } = deps;

  /** The link's deck still in force at `now`, whoever sent it. */
  const inForce = (state: InboxState, now: number): WaitingDeck | null =>
    state.waiting !== null && state.waiting.expiresAt > now ? state.waiting : null;

  /** Why a send can't go in now, or null when it may. Only this grant's own deck has its title opened, never its blob. */
  async function refusal(state: InboxState, now: number, day: string, replace: boolean): Promise<DeckSend | null> {
    const waiting = inForce(state, now);
    if (waiting !== null && (waiting.grantId !== grantId || !replace)) {
      const title =
        waiting.grantId === grantId ? await openTitle(platform, key, linkId, waiting.id, waiting.title) : null;
      return { kind: "waiting", own: title === null ? null : { title, sentAt: waiting.sentAt } };
    }
    if (state.sentToday >= DECKS_PER_DAY)
      return { kind: "limited", retryAfter: Math.max(1, Math.ceil((berlinToUtc(addDays(day, 1), 0) - now) / 1000)) };
    return state.grantLive ? null : { kind: "ended" };
  }

  return {
    async send(payload, replace) {
      const { json, packed } = await packDeck(platform, payload);
      if (DECK_OVERHEAD + packed.length > MAX_SEALED_DECK_BYTES)
        return { kind: "tooLarge", bytes: DECK_OVERHEAD + packed.length, max: MAX_SEALED_DECK_BYTES };
      const digest = await deckDigest(platform, key, json);
      // A refused write means another send or the app changed the link's deck since the read (or the grant ended): read again and
      // decide on that, so the answer is what holds then, not a guess.
      for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
        const now = clock.now();
        const day = berlinToday(clock);
        const state = await inbox.state(linkId, grantId, day);
        if (state === null) return { kind: "ended" };
        const waiting = inForce(state, now);
        if (waiting !== null && waiting.grantId === grantId && sameDigest(waiting.digest, digest))
          return { kind: "unchanged", id: waiting.id, expiresAt: waiting.expiresAt };
        const refused = await refusal(state, now, day, replace);
        if (refused !== null) return refused;
        const id = randomId(platform);
        const expiresAt = now + DECK_DAYS * DAY_MS;
        const [sealed, title] = await Promise.all([
          sealPacked(platform, key, linkId, id, packed),
          sealTitle(platform, key, linkId, id, payload.title),
        ]);
        const replaces = waiting === null ? null : waiting.id;
        if (
          await inbox.put(
            { id, linkId, grantId, sentAt: now, expiresAt, sealed, digest, title },
            { replaces, now, day, perDay: DECKS_PER_DAY },
          )
        ) {
          return { kind: replaces === null ? "queued" : "replaced", id, expiresAt };
        }
      }
      return { kind: "busy" };
    },
  };
}
