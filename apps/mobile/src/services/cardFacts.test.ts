import { toDayNumber } from "@studium-autopilot/core";
import { afterEach, describe, expect, it } from "vitest";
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

describe("the student's own memory", () => {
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
