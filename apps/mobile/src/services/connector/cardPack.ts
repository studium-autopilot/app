/**
 * The flashcards for the student's assistant (docs/connector.md), part of the connector from consent 8: every deck's cards with
 * their text and how well each sits, sealed under the link's K and put on the connector, which then offers the link's assistants
 * `flashcards` and `update_flashcards`. Built from what the screens show, with each contact of the snapshot's (after a refresh, when the app
 * leaves, after an assistant's change), when the cards or what the student learnt changed since the last pack the server took, at
 * most every 3 minutes and 20 times a Berlin day. Past 1 MB whole decks stay out, a paused one first, then the one not learnt with
 * for longest; the assistant is told which. It goes with the link (Alle trennen und löschen, the server's 30 days). One run at a time; a
 * failure never fails a refresh or the snapshot's upload.
 */
import { berlinToday, currentOptions, type AgentCardsInput, type DeckId } from "@studium-autopilot/core";
import { buildCardPack } from "@studium-autopilot/connector/client";
import type { CardPackValues } from "../../data/deviceRepo";
import type { Runtime } from "../runtime";
import { clientOf, forgetLink, keychainOf, sameLink, sawCards, setConnector } from "./common";
import { afterPack, hex, mayPack, type PackLimits } from "./packs";

/** The app's own spacing and daily cap; the server's are 2 minutes and 24 (docs/connector.md). */
export const CARD_PACK_LIMITS: PackLimits = { every: 3 * 60_000, perDay: 20 };

const setCards = (rt: Runtime, patch: Partial<CardPackValues>) =>
  setConnector(rt, { cards: { ...rt.device.connector.cards, ...patch } });

type Cards = Omit<AgentCardsInput, "leaveOut">;

/** The cards' states as the screens show them (`cardFacts.ts`), so an assistant names the due days and recall the app does. */
export type StatesOf = (rt: Runtime) => Cards["states"];

const cardsOf = (rt: Runtime, statesOf: StatesOf): Cards => {
  const { decks, notes, reviews, options } = rt.learning;
  return { decks, notes, states: statesOf(rt), reviews, dayStartHour: currentOptions(options).dayStartHour };
};

/**
 * Whatever changes the pack changes it: the decks, every note and card, and each rating (the log only grows). The states by card,
 * since the database gives them in another order than the learning before a restart left them in.
 */
const contentOf = ({ decks, notes, states, reviews, dayStartHour }: Cards) => {
  const byCard = [...states].sort(([a], [b]) => (a < b ? -1 : 1));
  return JSON.stringify([dayStartHour, decks, notes, byCard, reviews.length, reviews.at(-1)]);
};

/** Every deck, the one to keep longest first: not paused, then the one learnt with last, then the student's order. */
export function keepOrder({ decks, notes, reviews }: Pick<Cards, "decks" | "notes" | "reviews">): DeckId[] {
  const deckOf = new Map(notes.map((note) => [note.id, note.deckId]));
  const last = new Map<DeckId, number>();
  for (const { cardId, t } of reviews) {
    const deck = deckOf.get(cardId.split("-")[0] as string);
    if (deck !== undefined && t > (last.get(deck) ?? 0)) last.set(deck, t);
  }
  return [...decks]
    .sort((a, b) => Number(a.paused) - Number(b.paused) || (last.get(b.id) ?? 0) - (last.get(a.id) ?? 0))
    .map((deck) => deck.id);
}

const running = new WeakMap<Runtime, Promise<void>>();

/** The pack being sent, if any (the store's `close` waits for it). */
export const runningCards = (rt: Runtime): Promise<void> | null => running.get(rt) ?? null;

/** The pack, if one is due. Never rejects; the screens hear of the outcome. */
export function sendCardPack(rt: Runtime, statesOf: StatesOf): Promise<void> {
  const current = running.get(rt);
  if (current) return current;
  const run = sendCards(rt, statesOf)
    .catch(async (error: unknown) => {
      rt.deps.onError?.(error, "connector");
      if (rt.connector.linked) await setCards(rt, { problem: "app" }).catch(() => undefined);
    })
    .finally(() => {
      running.delete(rt);
      rt.changed();
    });
  running.set(rt, run);
  return run;
}

async function sendCards(rt: Runtime, statesOf: StatesOf): Promise<void> {
  const deps = rt.deps.connector;
  const client = clientOf(rt);
  if (!deps || !client || !rt.connector.linked || !sawCards(rt)) return;
  // The snapshot first: a new link's is on its way, and every tool of the assistant's reads it.
  if (rt.device.connector.uploadAt === null) return;
  const now = rt.deps.clock.now();
  const today = berlinToday(rt.deps.clock);
  if (!mayPack(rt.device.connector.cards, now, today, CARD_PACK_LIMITS)) return;
  // After every await: "Alle trennen und löschen" meanwhile must not be written over with what this link heard.
  const live = sameLink(rt);
  const cards = cardsOf(rt, statesOf);
  const hash = hex(await deps.sha256(deps.seal.utf8Encode(contentOf(cards))));
  if (!live() || rt.device.connector.cards.hash === hash) return;
  const link = await keychainOf(rt).link();
  if (!live()) return;
  if (!link) return forgetLink(rt);
  const built = await buildCardPack(deps.seal, link.key, link.linkId, cards, {
    built: now,
    keep: () => keepOrder(cards),
  });
  if (!live()) return;
  if (built === null) return setCards(rt, { problem: "too-large" });
  const answer = await client.putCards(link, built.bytes);
  if (!live()) return;
  const patch = afterPack(rt.device.connector.cards, answer, { hash, now, today, off: "cards_off" });
  if (patch === "gone") return forgetLink(rt);
  return setCards(rt, answer.kind === "ok" ? { ...patch, decks: built.decks, left: built.left } : patch);
}
