import {
  applyCardEvent,
  DEFAULT_LEARNING_OPTIONS,
  fromDayNumber,
  learningDayStart,
  newCardState,
  toDayNumber,
  type CardState,
  type LearningOptions,
  type ReviewEntry,
} from "@studium-autopilot/core";
import { afterEach, describe, expect, it } from "vitest";
import { createCardFacts } from "./cardFacts";
import { cardIndex } from "./learningView";
import { closeStores, twoCards } from "./testing/cardStore";

afterEach(closeStores);

const HOUR = 3_600_000;
const exam = (start: string) => ({ title: "Klausur", category: "exam" as const, start, moduleCode: "S110" });

/** The store of `twoCards` with `n` more cards in its deck. */
async function manyCards(n: number) {
  const made = await twoCards();
  const text = Array.from({ length: n }, (_, i) => `Frage ${i} :: Antwort ${i}`).join("\n\n");
  await (await made.store.actions.learning.previewImport(made.deckId, text)).apply();
  const learning = () => made.store.getSnapshot().learning;
  return { ...made, learning, row: () => learning().decks[0]! };
}

describe("cards before an exam", () => {
  it("bring in as many new ones a day as it takes, unless the student switched that off", async () => {
    const { store, learning, row } = await manyCards(298);
    await store.actions.study.setModuleState("S110", { status: "running" });
    expect(row().newCount).toBe(20);
    await store.actions.study.addOwnEvent(exam("2026-11-29"));
    // 300 cards in the ten days that leave another ten to repeat them.
    expect(row()).toMatchObject({
      newCount: 30,
      exam: { over: false, date: "2026-11-29", estimated: false, newPerDay: 30, tooMany: false },
    });
    expect(learning().due.new).toBe(30);
    const session = await store.actions.learning.startLearning({});
    expect(session.getSnapshot().remaining).toBe(30);
    session.close();
    await store.actions.learning.setLearningOptions({ examPace: false });
    expect(row()).toMatchObject({ newCount: 20, exam: { over: false, newPerDay: null } });
  });

  it("say nothing of more cards a day where the student's own limits decide", async () => {
    const { store, row } = await manyCards(1000);
    await store.actions.study.setModuleState("S110", { status: "running" });
    await store.actions.study.addOwnEvent(exam("2026-11-19"));
    const limits = (newPerModule: number, newTotal: number) =>
      store.actions.learning.setLearningOptions({ newPerModule, newTotal });
    expect(row().exam).toMatchObject({ newPerDay: 40, tooMany: true });
    await limits(75, 75);
    expect(row()).toMatchObject({ newCount: 75, exam: { newPerDay: null, tooMany: true } });
    await limits(20, 0);
    expect(row()).toMatchObject({ newCount: 0, exam: { newPerDay: null, tooMany: false } });
  });

  it("come once more before it when their day would be after it, and the button says so", async () => {
    const { store, learning, advance } = await twoCards().then((made) => ({
      ...made,
      learning: () => made.store.getSnapshot().learning,
    }));
    await store.actions.study.setModuleState("S110", { status: "running" });
    await store.actions.learning.setLearningOptions({ learningSteps: [] });
    await store.actions.study.addOwnEvent(exam("2026-11-15"));
    const review = async () => {
      const session = await store.actions.learning.startLearning({});
      const { card, preview } = session.getSnapshot();
      await session.answer(3, 1000);
      session.close();
      return { card: card!, said: preview![2] };
    };
    await review();
    advance(48 * HOUR);
    const { card, said } = await review();
    // Seven days on, 18.11., is after the exam of the 15.11.
    const due = learning().noteCards(card.noteId)[0]!.due!;
    expect(due < "2026-11-15").toBe(true);
    expect(said.dueDay).toBe(toDayNumber(due));
  });

  it("rest only when the student says so once it is over", async () => {
    const { store, row, advance } = await manyCards(1);
    await store.actions.study.setModuleState("S110", { status: "running" });
    await store.actions.study.addOwnEvent(exam("2026-11-10"));
    advance(48 * HOUR);
    await store.actions.learning.setLearningOptions({ dailyGoal: 40 });
    expect(row()).toMatchObject({ exam: { over: true, date: "2026-11-10" }, newCount: 3, deck: { paused: false } });
  });
});

describe("what the readers of the cards are given", () => {
  /** The facts of a card learnt on the 09.11. and due on the 16.11., with the module's exam from the store's study. */
  async function facts(patch: Partial<LearningOptions> = {}, start: string | null = "2026-11-12") {
    const { store, deckId } = await twoCards();
    await store.actions.study.setModuleState("S110", { status: "running" });
    if (start) await store.actions.study.addOwnEvent(exam(start));
    const { study, learning } = store.getSnapshot();
    const decks = learning.decks.map((row) => row.deck);
    const notes = learning.notes(deckId).map((note) => ({ ...note, sourceKey: null }));
    const last = toDayNumber("2026-11-09");
    const state: CardState = {
      ...newCardState(),
      phase: "review",
      stability: 7,
      difficulty: 5,
      intervalDays: 7,
      dueDay: last + 7,
      dueAt: learningDayStart(last + 7, 4),
      lastReviewAt: learningDayStart(last, 4) + HOUR,
      reps: 2,
    };
    const id = notes[0]!.id;
    const made = createCardFacts()({
      index: cardIndex(decks, notes),
      decks,
      states: new Map([[id, state]]),
      reviews: [],
      versions: [{ from: 0, options: { ...DEFAULT_LEARNING_OPTIONS, ...patch } }],
      study,
      modules: ["S110"],
      today: "2026-11-09",
      now: learningDayStart(last, 4) + 2 * HOUR,
    });
    const due = (states: ReadonlyMap<string, CardState>) => fromDayNumber(states.get(id)!.dueDay);
    return { made, due };
  }

  it("counts a later day as the app will count it then: past the exam a card is back on its own day", async () => {
    const { made, due } = await facts();
    expect(due(made.states) < "2026-11-12").toBe(true);
    expect(due(made.on(toDayNumber("2026-11-12")).states)).toBe(due(made.states));
    expect(due(made.on(toDayNumber("2026-11-13")).states)).toBe("2026-11-16");
  });

  it("lets a check look ahead to a known exam whatever new cards do, never to an estimated one", async () => {
    const known = await facts({ examPace: false });
    expect(known.made.examDays.size).toBe(0);
    expect(known.made.checkDays.get("S110")).toBe(toDayNumber("2026-11-12"));
    const guessed = await facts({}, null);
    expect(guessed.made.exams.get("S110")).toMatchObject({ over: false, estimated: true });
    expect(guessed.made.examDays.size).toBe(1);
    expect(guessed.made.checkDays.size).toBe(0);
  });
});

describe("the student's own memory", () => {
  it("counts tomorrow with today's answers in it, as the app will tomorrow", async () => {
    const { store, learning, deckId } = await manyCards(58);
    const decks = learning().decks.map((row) => row.deck);
    const notes = learning()
      .notes(deckId)
      .map((note) => ({ ...note, sourceKey: null }));
    const options = { ...DEFAULT_LEARNING_OPTIONS, learningSteps: [], relearningSteps: [] };
    const states = new Map<string, CardState>();
    const reviews: ReviewEntry[] = [];
    const start = toDayNumber("2026-11-09");
    const rate = (cardId: string, day: number, rating: 1 | 3) => {
      const seq = reviews.length;
      const t = learningDayStart(day, 4) + HOUR + seq;
      const event = { id: `d:${seq}`, device: "d", seq, t, kind: "rate", cardId, rating, durationMs: 1000 } as const;
      const { state, review } = applyCardEvent(states.get(cardId), event, options);
      states.set(cardId, state);
      reviews.push(review!);
    };
    for (const note of notes) rate(note.id, start, 3);
    // The last ten wait; the others were forgotten today.
    const waiting = notes.slice(-10).map((note) => note.id);
    for (const note of notes.slice(0, -10)) rate(note.id, start + 2, 1);
    const input = {
      index: cardIndex(decks, notes),
      decks,
      states,
      reviews,
      versions: [{ from: 0, options }],
      study: store.getSnapshot().study,
      modules: [],
      today: "2026-11-11",
      now: learningDayStart(start + 2, 4) + 2 * HOUR,
    } as const;
    const today = createCardFacts()(input);
    const then = createCardFacts()({ ...input, today: "2026-11-12", now: learningDayStart(start + 3, 4) + HOUR });
    const intervals = (from: ReadonlyMap<string, CardState>) => waiting.map((id) => from.get(id)!.intervalDays);
    expect(intervals(today.on(start + 3).states)).toEqual(intervals(then.states));
    expect(intervals(then.states)).not.toEqual(intervals(today.states));
    expect(today.on(start + 2).states).toBe(today.states);
  });

  it("brings a quick forgetter's cards back sooner, from the day after, on every reader alike", async () => {
    const { store, learning, advance } = await manyCards(58);
    await store.actions.learning.setLearningOptions({
      newPerModule: 60,
      newTotal: 60,
      dailyGoal: 0,
      learningSteps: [],
    });
    expect(learning().memory).toMatchObject({ answers: 0, pace: "usual" });
    const day = async (rating: 1 | 3) => {
      const session = await store.actions.learning.startLearning({});
      for (let n = session.getSnapshot().remaining; n > 0 && session.getSnapshot().card; n--)
        await session.answer(rating, 1000);
      session.close();
    };
    await day(3);
    advance(48 * HOUR);
    await day(1);
    // Today's answers count from tomorrow: nothing moves under the student while they learn.
    expect(learning().memory.answers).toBe(0);
    advance(24 * HOUR);
    await store.actions.learning.setLearningOptions({ dailyGoal: 40 });
    expect(learning().memory).toMatchObject({ pace: "sooner" });
    expect(learning().memory.answers).toBe(60);
    expect(learning().memory.weights[2]).toBeLessThan(learning().options.weights[2]!);
  });
});
