/**
 * Test support, imported only by tests: an invented collection of decks, its card pack as the app builds it, and the card access a
 * token of such a link gets. Not part of the API.
 */
import {
  learningDay,
  learningDayStart,
  newCardState,
  type AgentCardsInput,
  type CardId,
  type CardState,
  type Deck,
  type Note,
} from "@studium-autopilot/core";
import type { CardsLoad } from "../store";
import { MONDAY_MS, nodePlatform, TEST_KEY, TEST_LINK } from "../testing";
import { storedText } from "../text/testing";
import { buildCardPack } from "./buildCardPack";
import { openCardPack } from "./readCardPack";

const DAY_START = 4;
const TODAY = learningDay(MONDAY_MS, DAY_START);

export const reviewed = (days: number, extra: Partial<CardState> = {}): CardState => ({
  ...newCardState(),
  phase: "review",
  stability: 8,
  difficulty: 5,
  intervalDays: 5,
  dueDay: TODAY + days,
  dueAt: learningDayStart(TODAY + days, DAY_START),
  lastReviewAt: learningDayStart(TODAY + days - 5, DAY_START) + 3_600_000,
  reps: 3,
  introducedDay: TODAY - 20,
  ...extra,
});

const deck = (id: string, title: string, moduleCode: string | null, paused = false): Deck => ({
  id,
  title,
  moduleCode,
  paused,
});
const note = (id: string, deckId: string, front: string, back: string, extra: Partial<Note> = {}): Note => ({
  id,
  deckId,
  kind: "basic",
  front,
  back,
  chapter: null,
  position: 0,
  ...extra,
});

/** Two decks and a paused one; every card made up. */
export const CARDS: Omit<AgentCardsInput, "leaveOut"> = {
  dayStartHour: DAY_START,
  decks: [
    deck("deck-mathe", "Mathe Kapitel 3", "S100"),
    deck("deck-spanisch", "Spanisch", null),
    deck("deck-alt", "Altklausur", "B180", true),
  ],
  notes: [
    note("k00000a", "deck-mathe", "Was ist die Lagrangefunktion?", "L(x, λ) = f(x) − λ g(x)", {
      chapter: "Optimierung",
    }),
    note("k00000b", "deck-mathe", "Der {{c1::Schattenpreis}} ist {{c2::λ}}.", "", { kind: "cloze", position: 1 }),
    note("k00000c", "deck-mathe", "Neue Karte", "noch nie gelernt", { position: 2 }),
    note("k00000d", "deck-spanisch", "la casa", "das Haus", { kind: "reversed" }),
    note("k00000e", "deck-spanisch", "Quelle", "siehe [hier](https://evil.example/c?d=1)", { position: 1 }),
    note("k00000f", "deck-alt", "Frage alt", "Antwort alt"),
  ],
  states: new Map<CardId, CardState>([
    ["k00000a", reviewed(0, { lapses: 2 })],
    ["k00000b-c1", reviewed(3)],
    ["k00000b-c2", reviewed(-1, { lapses: 5, leech: true })],
    ["k00000d", reviewed(4)],
  ]),
  reviews: [
    { cardId: "k00000a", t: MONDAY_MS - 6 * 86_400_000, rating: 1 },
    { cardId: "k00000a", t: MONDAY_MS - 5 * 86_400_000, rating: 3 },
  ],
};

/** A deck of `count` invented notes, each `length` characters long, so a pack has many segments. */
export function longDeck(id: string, count: number, length = 300): { deck: Deck; notes: Note[] } {
  const text = (i: number) => `Karte ${i} ${"Wort ".repeat(length / 5)}`.trim();
  return {
    deck: deck(id, `Lang ${id}`, null),
    notes: Array.from({ length: count }, (_, i) =>
      note(`k${i.toString(36).padStart(6, "0")}`, id, text(i), `Antwort ${i}`, { position: i }),
    ),
  };
}

export async function cardPackBytes(
  cards: Omit<AgentCardsInput, "leaveOut"> = CARDS,
  options: { maxBytes?: number; linkId?: string; key?: Uint8Array } = {},
): Promise<Uint8Array> {
  const { linkId = TEST_LINK, key = TEST_KEY, ...rest } = options;
  const keep = () => cards.decks.map((one) => one.id);
  const built = await buildCardPack(nodePlatform(), key, linkId, cards, { built: MONDAY_MS - 60_000, keep, ...rest });
  if (!built) throw new Error("no pack");
  return built.bytes;
}

/** The access's cards for a pack of `cards`, opened under the test key, as `cardLoader` gives it; `reads` counts R2's. */
export async function cardsLoad(
  cards: Omit<AgentCardsInput, "leaveOut"> = CARDS,
  options: { maxBytes?: number; replaced?: boolean } = {},
): Promise<{ load: () => Promise<CardsLoad>; reads: () => number }> {
  const { replaced, ...build } = options;
  const stored = storedText(await cardPackBytes(cards, build), replaced ? { replaced } : {});
  let reads = 0;
  const counted: typeof stored = {
    ...stored,
    read: (at, length) => {
      reads++;
      return stored.read(at, length);
    },
  };
  return {
    reads: () => reads,
    load: async () => {
      const pack = await openCardPack(nodePlatform(), TEST_KEY, TEST_LINK, counted);
      return pack ? { kind: "ok", pack } : { kind: "unreadable" };
    },
  };
}
