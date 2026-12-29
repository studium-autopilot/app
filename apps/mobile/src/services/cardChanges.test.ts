import { afterEach, describe, expect, it } from "vitest";
import { compareRows } from "@studium-autopilot/core";
import { storedNotes } from "../data/learningRepo";
import { allRows } from "../data/userRows";
import { addDeck, addNote, removeDeck, updateDeck, updateNote } from "./cardActions";
import { closeDevices, mathe, MINUTE, NOON, recordOf } from "./testing/cardsDevice";

afterEach(closeDevices);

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
      removed: [{ id: b }],
      deckBefore: { title: "Mathe", moduleCode: null },
    });
    expect(await m.cards()).toEqual(["A=neu", "C=c", "D=d"]);
    expect(await m.id("A")).toBe(a);
    expect(await m.deckNow()).toMatchObject({ title: "Analysis", moduleCode: "S100" });
    m.later();
    expect(await m.undo([recordOf(applied)])).toEqual({ undone: 4, kept: 0, decksKept: 0 });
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
    expect(applied).toEqual({ record: null, kept: 2, gone: 0, deck: "kept" });
    expect(await m.cards()).toEqual(["A=meins", "B=meins", "C=c"]);
    expect((await m.deckNow())?.title).toBe("Mein Mathe");
  });

  it("still says that the deck's module stayed the student's after an earlier change renamed the deck beside it", async () => {
    const m = await mathe();
    m.later();
    await updateDeck(m.rt, m.deck, { moduleCode: "B110" });
    m.later();
    expect(recordOf(await m.apply(m.change({ title: "Analysis" }), NOON))).toMatchObject({ title: "Analysis" });
    expect(await m.apply(m.change({ module: "S100" }), NOON + 1)).toMatchObject({ record: null, deck: "kept" });
    expect(await m.deckNow()).toMatchObject({ title: "Analysis", moduleCode: "B110" });
  });

  it("counts cards the deck no longer has, says when the deck itself is gone, and touches no other deck", async () => {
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
      gone: 0,
      deck: "gone",
    });
  });

  it("keeps the deck's module when the student's catalog lacks the one it names", async () => {
    const m = await mathe();
    expect(await m.apply(m.change({ module: "Z999" }))).toEqual({ record: null, kept: 0, gone: 0 });
    expect((await m.deckNow())?.moduleCode).toBeNull();
  });

  it("says nothing of the student where a newer change of the assistant's stands, and leaves that", async () => {
    const m = await mathe();
    const a = await m.id("A");
    m.later();
    await m.apply(m.change({ title: "Analysis", notes: [[a, "basic", "A", "neuer", null]] }), NOON + MINUTE);
    const older = await m.apply(m.change({ title: "Alt", notes: [[a, "basic", "A", "älter", null]] }), NOON);
    expect(older).toEqual({ record: null, kept: 0, gone: 0 });
    expect(await m.cards()).toEqual(["A=neuer", "B=b", "C=c"]);
  });

  it("deletes a card as of when it was sent, so an edit made after that on another device wins once they merge", async () => {
    const m = await mathe();
    const a = await m.id("A");
    m.later(2 * MINUTE);
    await m.apply(m.change({ remove: [a] }), NOON);
    const deleted = (await allRows(m.rt.db)).find((row) => row.key === a)!;
    expect(deleted).toMatchObject({ deleted: true, origin: "assistant", effectiveAt: NOON });
    const { effectiveAt: _, origin: __, ...plain } = deleted;
    const edited = { ...plain, deleted: false, value: '{"front":"A"}', t: NOON + MINUTE, device: "ipad" };
    expect(compareRows(edited, deleted)).toBeGreaterThan(0);
    expect(compareRows({ ...edited, t: NOON - MINUTE }, deleted)).toBeLessThan(0);
  });

  it("doesn't take its own changes for the student's when it then deletes the deck", async () => {
    const m = await mathe();
    const [a, b] = [await m.id("A"), await m.id("B")];
    // Both waited while the app was closed: the deletion was sent before the first was applied.
    m.later(5 * MINUTE);
    await m.apply(m.change({ notes: [[b, "basic", "B", "neu", null]], remove: [a] }), NOON);
    expect(await m.drop(NOON + MINUTE)).toMatchObject([{ id: m.deck, title: "Mathe" }]);
  });
});
