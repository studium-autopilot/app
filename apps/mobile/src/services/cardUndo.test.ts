import { afterEach, describe, expect, it } from "vitest";
import { removeDeck, updateDeck, updateNote } from "./cardActions";
import { rateCard } from "./learningLog";
import { closeDevices, mathe, recordOf } from "./testing/cardsDevice";

afterEach(closeDevices);

describe("Rückgängig for changed cards", () => {
  it("takes two changes to the same card back to before the first", async () => {
    const m = await mathe();
    const a = await m.id("A");
    const first = recordOf(await m.apply(m.change({ notes: [[a, "basic", "A", "eins", null]] })));
    m.later();
    const second = recordOf(await m.apply(m.change({ notes: [[a, "basic", "A", "zwei", null]] })));
    m.later();
    expect(await m.undo([second, first])).toEqual({ undone: 2, kept: 0, decksKept: 0 });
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
    expect(await m.undo([record])).toEqual({ undone: 1, kept: 2, decksKept: 0 });
    expect(await m.cards()).toEqual(["A=meins", "B=b", "C=c", "E=e"]);
  });

  it("brings nothing back into a deck the student deleted since", async () => {
    const m = await mathe();
    const record = recordOf(await m.apply(m.change({ remove: [await m.id("A")] })));
    m.later();
    await removeDeck(m.rt, m.deck);
    m.later();
    expect(await m.undo([record])).toEqual({ undone: 0, kept: 0, decksKept: 0 });
    expect(await m.cards()).toEqual([]);
  });

  const edit = (back: string) => ({ kind: "basic" as const, front: "A", back });

  it("gives back what the student wrote between two changes to the same card, never what was there before them", async () => {
    const m = await mathe();
    const a = await m.id("A");
    const first = recordOf(await m.apply(m.change({ notes: [[a, "basic", "A", "eins", null]] })));
    m.later();
    await updateNote(m.rt, a, edit("meins"));
    m.later();
    const second = recordOf(await m.apply(m.change({ notes: [[a, "basic", "A", "zwei", null]] })));
    m.later();
    expect(await m.undo([second, first])).toEqual({ undone: 1, kept: 1, decksKept: 0 });
    expect(await m.cards()).toEqual(["A=meins", "B=b", "C=c"]);
  });

  it("keeps a card the assistant added, the student edited and the assistant deleted", async () => {
    const m = await mathe();
    const first = recordOf(await m.apply(m.change({ notes: [[null, "basic", "D", "d", null]] })));
    const d = await m.id("D");
    m.later();
    await updateNote(m.rt, d, { kind: "basic", front: "D", back: "meins" });
    m.later();
    const second = recordOf(await m.apply(m.change({ remove: [d] })));
    m.later();
    expect(await m.undo([second, first])).toEqual({ undone: 1, kept: 1, decksKept: 0 });
    expect(await m.cards()).toEqual(["A=a", "B=b", "C=c", "D=meins"]);
  });

  it("brings a deleted deck back with the student's edits, and takes back only what nobody touched", async () => {
    const m = await mathe();
    const [a, b] = [await m.id("A"), await m.id("B")];
    const first = recordOf(
      await m.apply(
        m.change({
          title: "KI",
          notes: [
            [a, "basic", "A", "neu", null],
            [b, "basic", "B", "neu", null],
            [null, "basic", "D", "d", null],
          ],
        }),
      ),
    );
    m.later();
    await updateNote(m.rt, a, edit("meins"));
    await updateNote(m.rt, await m.id("D"), { kind: "basic", front: "D", back: "meins" });
    await updateDeck(m.rt, m.deck, { title: "Mein Titel" });
    m.later();
    const dropped = await m.drop();
    m.later();
    expect(await m.undo([first], dropped)).toEqual({ undone: 1, kept: 2, decksKept: 1 });
    expect(await m.cards()).toEqual(["A=meins", "B=b", "C=c", "D=meins"]);
    expect((await m.deckNow())?.title).toBe("Mein Titel");
  });

  it("goes back to the student's name of a deck, and takes a rename back also when they paused the deck since", async () => {
    const m = await mathe();
    const first = recordOf(await m.apply(m.change({ title: "Eins" })));
    m.later();
    await updateDeck(m.rt, m.deck, { title: "Meiner" });
    m.later();
    const second = recordOf(await m.apply(m.change({ title: "Zwei" })));
    m.later();
    await updateDeck(m.rt, m.deck, { paused: true });
    m.later();
    expect(await m.undo([second, first])).toEqual({ undone: 1, kept: 0, decksKept: 1 });
    expect(await m.deckNow()).toMatchObject({ title: "Meiner", paused: true });
  });
});
