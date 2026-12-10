/**
 * Test support, imported only by tests: a small invented collection with every case the format must carry, and a generator of
 * large invented collections (vocabulary or lecture-length notes) for the speed and size checks. Not part of the package API.
 */
import { newCardState, type CardState } from "../learning/cardState";
import { cardsOfNote, type Deck, type Note, type NoteKind } from "../learning/cards";
import { learningDayStart } from "../learning/day";
import type { CardId } from "../learning/events";
import type { Rating } from "../learning/fsrs";
import type { ReviewEntry } from "../learning/replay";
import { toDayNumber } from "../time/isoDate";
import type { AgentCardsInput } from "./build";

export const HOUR = 3_600_000;
export const DAY_MS = 24 * HOUR;
export const TODAY = toDayNumber("2026-11-23");
export const NOW = learningDayStart(TODAY, 4) + 10 * HOUR;

export type Review = Pick<ReviewEntry, "cardId" | "t" | "rating">;

const note = (deckId: string, id: string, kind: NoteKind, front: string, back: string, chapter: string | null, position: number): Note => ({
  id,
  deckId,
  kind,
  front,
  back,
  chapter,
  position,
});

export const review = (extra: Partial<CardState>): CardState => ({
  ...newCardState(),
  phase: "review",
  step: 0,
  stability: 12.34567891,
  difficulty: 4.56789012,
  intervalDays: 12,
  dueDay: TODAY + 3,
  dueAt: learningDayStart(TODAY + 3, 4),
  lastReviewAt: NOW - 9 * DAY_MS,
  reps: 4,
  introducedDay: TODAY - 30,
  ...extra,
});

/** Four decks: one without module, one with module, chapters and a cloze, one paused, one to leave out. */
export function smallCollection(): AgentCardsInput & { reviews: Review[] } {
  const decks: Deck[] = [
    { id: "d-vocab", moduleCode: null, title: "Spanisch Wörter", paused: false },
    { id: "d-micro", moduleCode: "MIK-1", title: "Mikro: Marktformen", paused: false },
    { id: "d-stat", moduleCode: "STA-2", title: "Statistik", paused: true },
    { id: "d-left", moduleCode: null, title: "Französisch", paused: false },
  ];
  const notes: Note[] = [
    // Positions out of array order on purpose: deck order is `position`.
    note("d-vocab", "k00000b", "reversed", "el perro", "der Hund", "Lektion 1", 20),
    note("d-vocab", "k00000a", "basic", "la casa", "das Haus", "Lektion 1", 10),
    note("d-vocab", "k00000c", "basic", "el gato", "die Katze", "Lektion 2", 30),
    note("d-vocab", "k00000d", "reversed", "la mesa", "der Tisch", null, 40),
    note("d-micro", "k00001a", "cloze", "Ein {{c1::Monopol}} hat {{c2::einen Anbieter::wie viele?}}.", "Marktformen nach Stackelberg", "Kapitel 3: Märkte", 0),
    note("d-micro", "k00001b", "basic", "Was ist der Grenznutzen?", "Der Nutzen der letzten Einheit.\nZweite Zeile 🙂", "Kapitel 1", 1),
    note("d-stat", "k00002a", "basic", "Varianz", "Mittlere quadrierte Abweichung", null, 0),
    note("d-left", "k00003a", "reversed", "la maison", "das Haus", null, 0),
    note("d-gone", "k00004a", "basic", "Waise", "ohne Deck", null, 0),
  ];
  const states = new Map<CardId, CardState>([
    ["k00000a", review({})],
    ["k00000b", review({ lapses: 3, leech: true, reps: 11 })],
    ["k00000b-r", review({ phase: "relearning", step: 0, lapses: 1, dueAt: NOW + 10 * 60_000, dueDay: 0, intervalDays: 3 })],
    ["k00000d", { ...newCardState(), buriedDay: TODAY }],
    ["k00001a-c1", { ...newCardState(), phase: "learning", step: 1, stability: 2.3065, difficulty: 2.11810397, dueAt: NOW + 10 * 60_000, lastReviewAt: NOW - HOUR, reps: 2, introducedDay: TODAY }],
    ["k00001a-c2", review({ lapses: 1, dueDay: TODAY - 2, dueAt: learningDayStart(TODAY - 2, 4) })],
    ["k00001b", review({ suspended: true, leech: true, lapses: 9, reps: 20 })],
    ["k00002a", review({ dueDay: TODAY - 5 })],
    ["k00003a", review({})],
  ]);
  const at = (days: number) => NOW - days * DAY_MS;
  const reviews: Review[] = [
    { cardId: "k00000a", t: at(30), rating: 3 },
    { cardId: "k00000a", t: at(9), rating: 4 },
    { cardId: "k00000b", t: at(40), rating: 1 },
    { cardId: "k00000b", t: at(20), rating: 1 },
    { cardId: "k00000b", t: at(9), rating: 2 },
    { cardId: "k00000b-r", t: at(1), rating: 1 },
    { cardId: "k00001a-c1", t: at(0.05), rating: 3 },
    { cardId: "k00001a-c2", t: at(12), rating: 1 },
    { cardId: "k00001a-c2", t: at(10), rating: 3 },
    { cardId: "k00001b", t: at(3), rating: 1 },
    { cardId: "k00003a", t: at(9), rating: 3 },
  ];
  return { decks, notes, states, reviews, dayStartHour: 4, leaveOut: new Set(["d-left"]) };
}

/** Deterministic numbers in [0, 1). */
function randomSource(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const SYLLABLES = ["ka", "lo", "mü", "ter", "ber", "schaf", "ung", "ä", "rei", "zen", "pro", "dukt", "kos", "ten", "markt", "wert"];

export type CollectionKind = "vocab" | "lecture";

/** `noteCount` invented notes in decks of 500, about 70 % of their cards learnt, and `reviewCount` ratings over them. */
export function largeCollection(noteCount: number, kind: CollectionKind, reviewCount: number): AgentCardsInput {
  const random = randomSource(noteCount * 7 + (kind === "vocab" ? 1 : 2));
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)] as T;
  const word = () => Array.from({ length: 2 + Math.floor(random() * 3) }, () => pick(SYLLABLES)).join("");
  const words = (n: number) => Array.from({ length: n }, word).join(" ");
  const decks: Deck[] = [];
  const notes: Note[] = [];
  const states = new Map<CardId, CardState>();
  const cardIds: CardId[] = [];
  for (let i = 0; i < noteCount; i++) {
    const deckIndex = Math.floor(i / 500);
    if (i % 500 === 0) decks.push({ id: `deck-${deckIndex}`, moduleCode: deckIndex % 3 ? `MOD-${deckIndex}` : null, title: `Stapel ${deckIndex}`, paused: false });
    const id = `k${i.toString(36).padStart(6, "0")}`;
    const lecture = kind === "lecture";
    const cloze = lecture && i % 4 === 0;
    const n: Note = cloze
      ? note(`deck-${deckIndex}`, id, "cloze", `${words(6)} {{c1::${words(2)}}} ${words(5)} {{c2::${words(2)}::${word()}}} ${words(4)}.`, words(4), `Kapitel ${Math.floor((i % 500) / 40) + 1}: ${words(2)}`, i)
      : lecture
        ? note(`deck-${deckIndex}`, id, i % 3 ? "basic" : "reversed", `${words(10)}?`, words(30), `Kapitel ${Math.floor((i % 500) / 40) + 1}: ${words(2)}`, i)
        : note(`deck-${deckIndex}`, id, i % 2 ? "basic" : "reversed", word(), words(1 + Math.floor(random() * 2)), null, i);
    notes.push(n);
    for (const ref of cardsOfNote(n)) {
      cardIds.push(ref.id);
      if (random() < 0.3) continue;
      const stability = Math.round(random() * 200 * 1e8) / 1e8 + 0.5;
      const dueDay = TODAY - 10 + Math.floor(random() * 60);
      states.set(ref.id, {
        ...newCardState(),
        phase: "review",
        stability,
        difficulty: Math.round((1 + random() * 9) * 1e8) / 1e8,
        intervalDays: Math.max(1, Math.round(stability)),
        dueDay,
        dueAt: learningDayStart(dueDay, 4),
        lastReviewAt: NOW - Math.floor(random() * 90 * DAY_MS),
        reps: 1 + Math.floor(random() * 20),
        lapses: random() < 0.15 ? 1 + Math.floor(random() * 5) : 0,
        leech: random() < 0.02,
        introducedDay: TODAY - 100 + Math.floor(random() * 90),
      });
    }
  }
  const reviews: Review[] = Array.from({ length: reviewCount }, (_, i) => ({
    cardId: pick(cardIds),
    t: NOW - (reviewCount - i) * 60_000,
    rating: (1 + Math.floor(random() * 4)) as Rating,
  }));
  return { decks, notes, states, reviews, dayStartHour: 4 };
}
