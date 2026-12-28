import { afterEach, describe, expect, it } from "vitest";
import type { CardsChange } from "@studium-autopilot/connector/client";
import { publishedCalendar } from "@studium-autopilot/core";
import { storedDecks, storedNotes } from "../data/learningRepo";
import type { ChangedCards } from "../state/assistantChanges";
import { addDeck, addNote, removeDeck, updateDeck, updateNote } from "./cardActions";
import { applyCards, undoCards } from "./cardChanges";
import { rateCard } from "./learningLog";
import { openRuntime } from "./openRuntime";
import { writeRows } from "./rowWrite";
import type { Runtime } from "./runtime";
import { closeRuntime } from "./sync/testing/hookedRuntime";
import { createTestEnvironment } from "./testing/nodeDeps";

const NOON = Date.UTC(2026, 10, 16, 11, 0);
const MINUTE = 60_000;

const runtimes: Runtime[] = [];
afterEach(async () => {
  for (const rt of runtimes.splice(0)) await closeRuntime(rt);
});

/** A deck „Mathe“ with the cards A, B and C, written a minute before noon, then the clock at noon. */
async function mathe() {
  let now = NOON - MINUTE;
  const rt = await openRuntime(
    createTestEnvironment().deps({ now: () => now }),
    publishedCalendar(),
    () => undefined,
    () => undefined,
  );
  runtimes.push(rt);
  const deck = await addDeck(rt, { title: "Mathe", moduleCode: null });
  for (const front of ["A", "B", "C"]) await addNote(rt, deck, { kind: "basic", front, back: front.toLowerCase() });
  now = NOON;
  const notes = async () => (await storedNotes(rt.db)).filter((note) => note.deckId === deck);
  const id = async (front: string) => (await notes()).find((note) => note.front === front)?.id as string;
  const change = (more: Partial<CardsChange>): CardsChange => ({ deck, chapters: [], notes: [], remove: [], ...more });
  return {
    rt,
    deck,
    id,
    change,
    later: (ms = MINUTE) => void (now += ms),
    /** Each card's front and back, in the deck's order. */
    cards: async () => (await notes()).map((note) => `${note.front}=${note.back}`),
    deckNow: async () => (await storedDecks(rt.db)).find((one) => one.id === deck),
    apply: (cards: CardsChange, sent = now) =>
      writeRows(rt, (tx, at) =>
        applyCards(tx, at, cards, {
          assistant: { origin: "assistant", at: Math.min(sent, at.at) },
          random: rt.deps.random,
          knows: (code) => code === "S100",
        }),
      ),
    undo: (changes: readonly ChangedCards[], restored: readonly string[] = []) =>
      writeRows(rt, (tx, at) => undoCards(tx, at, changes, restored)),
  };
}
type Applied = Awaited<ReturnType<Awaited<ReturnType<typeof mathe>>["apply"]>>;
const recordOf = (applied: Applied) => applied.record as ChangedCards;

describe("an assistant's change to the cards of a deck", () => {
  it("adds at the end, rewrites in place, deletes, renames, and Rückgängig puts everything back", async () => {
    const m = await mathe();
    const [a, b] = [await m.id("A"), await m.id("B")];
    const applied = await m.apply(
      m.change({
        title: "Analysis",
        module: "S100",
        chapters: ["Reihen"],
        notes: [
          [null, "basic", "D", "d", 0],
          [a, "basic", "A", "neu", null],
        ],
        remove: [b],
      }),
    );
    expect(applied).toMatchObject({ kept: 0, gone: 0 });
    expect(recordOf(applied)).toMatchObject({
      title: "Analysis",
      moduleCode: "S100",
      removed: [b],
      deckBefore: { title: "Mathe", moduleCode: null },
    });
    expect(await m.cards()).toEqual(["A=neu", "C=c", "D=d"]);
    expect(await m.id("A")).toBe(a);
    expect(await m.deckNow()).toMatchObject({ title: "Analysis", moduleCode: "S100" });
    m.later();
    expect(await m.undo([recordOf(applied)])).toEqual({ undone: 4, kept: 0 });
    expect(await m.cards()).toEqual(["A=a", "B=b", "C=c"]);
    expect(await m.deckNow()).toMatchObject({ title: "Mathe", moduleCode: null });
  });

  it("keeps a card's chapter unless the change names one", async () => {
    const m = await mathe();
    const a = await m.id("A");
    await m.apply(m.change({ chapters: ["Folgen"], notes: [[a, "basic", "A", "a", 0]] }));
    m.later();
    await m.apply(m.change({ notes: [[a, "basic", "A", "a2", null]] }));
    const note = (await storedNotes(m.rt.db)).find((one) => one.id === a);
    expect([note?.back, note?.chapter]).toEqual(["a2", "Folgen"]);
  });

  it("leaves what the student changed after it was sent: a card's text, a card it deletes, the deck's name", async () => {
    const m = await mathe();
    const [a, b] = [await m.id("A"), await m.id("B")];
    m.later();
    await updateNote(m.rt, a, { kind: "basic", front: "A", back: "meins" });
    await updateNote(m.rt, b, { kind: "basic", front: "B", back: "meins" });
    await updateDeck(m.rt, m.deck, { title: "Mein Mathe" });
    m.later();
    const applied = await m.apply(
      m.change({ title: "Analysis", notes: [[a, "basic", "A", "neu", null]], remove: [b] }),
      NOON,
    );
    expect(applied).toEqual({ record: null, kept: 2, gone: 0 });
    expect(await m.cards()).toEqual(["A=meins", "B=meins", "C=c"]);
    expect((await m.deckNow())?.title).toBe("Mein Mathe");
  });

  it("counts cards the deck no longer has, all of them when the deck is gone, and touches no other deck", async () => {
    const m = await mathe();
    const other = await addDeck(m.rt, { title: "Statistik", moduleCode: null });
    await addNote(m.rt, other, { kind: "basic", front: "X", back: "x" });
    const x = await m.id("X").catch(() => undefined);
    expect(x).toBeUndefined();
    const foreign = (await storedNotes(m.rt.db)).find((note) => note.front === "X")?.id as string;
    expect(await m.apply(m.change({ notes: [[foreign, "basic", "X", "fremd", null]], remove: ["kgone01"] }))).toEqual({
      record: null,
      kept: 0,
      gone: 2,
    });
    expect((await storedNotes(m.rt.db)).find((note) => note.id === foreign)?.back).toBe("x");
    await removeDeck(m.rt, m.deck);
    expect(await m.apply(m.change({ notes: [[null, "basic", "D", "d", null]] }))).toEqual({
      record: null,
      kept: 0,
      gone: 1,
    });
  });

  it("keeps the deck's module when the student's catalog lacks the one it names", async () => {
    const m = await mathe();
    expect(await m.apply(m.change({ module: "Z999" }))).toEqual({ record: null, kept: 0, gone: 0 });
    expect((await m.deckNow())?.moduleCode).toBeNull();
  });
});

describe("Rückgängig for changed cards", () => {
  it("takes two changes to the same card back to before the first", async () => {
    const m = await mathe();
    const a = await m.id("A");
    const first = recordOf(await m.apply(m.change({ notes: [[a, "basic", "A", "eins", null]] })));
    m.later();
    const second = recordOf(await m.apply(m.change({ notes: [[a, "basic", "A", "zwei", null]] })));
    m.later();
    expect(await m.undo([second, first])).toEqual({ undone: 2, kept: 0 });
    expect(await m.cards()).toEqual(["A=a", "B=b", "C=c"]);
  });

  it("keeps a new card the student learnt, and a card they edited since", async () => {
    const m = await mathe();
    const a = await m.id("A");
    const record = recordOf(
      await m.apply(
        m.change({
          notes: [
            [null, "basic", "D", "d", null],
            [null, "reversed", "E", "e", null],
            [a, "basic", "A", "neu", null],
          ],
        }),
      ),
    );
    m.later();
    await rateCard(m.rt, `${await m.id("E")}-r`, 3, 1_000);
    await updateNote(m.rt, a, { kind: "basic", front: "A", back: "meins" });
    m.later();
    expect(await m.undo([record])).toEqual({ undone: 1, kept: 2 });
    expect(await m.cards()).toEqual(["A=meins", "B=b", "C=c", "E=e"]);
  });

  it("brings nothing back into a deck the student deleted since", async () => {
    const m = await mathe();
    const record = recordOf(await m.apply(m.change({ remove: [await m.id("A")] })));
    m.later();
    await removeDeck(m.rt, m.deck);
    m.later();
    expect(await m.undo([record])).toEqual({ undone: 0, kept: 0 });
    expect(await m.cards()).toEqual([]);
  });
});
