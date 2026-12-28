import { describe, expect, it } from "vitest";
import { CARD_QUEUE, MAX_SEALED_CHANGE_BYTES } from "../client/contract";
import { openPlanChange } from "../plan/changeBlob";
import { memoryPlanInbox, testPlanWriter } from "../plan/testing";
import { callTool, errorOf, fixedClock, nodePlatform, TEST_KEY, TEST_LINK, testHandler } from "../testing";
import { CARDS, cardsLoad, longDeck } from "./testing";

async function world(cards = CARDS, options: Parameters<typeof cardsLoad>[1] = {}) {
  const inbox = memoryPlanInbox();
  const plan = testPlanWriter(fixedClock(), inbox.store, undefined, undefined, CARD_QUEUE);
  const { handle } = await testHandler({ plan, deletes: true, cards: (await cardsLoad(cards, options)).load });
  const waiting = async () =>
    Promise.all(
      inbox.entries.map(async ({ id, sealed }) => {
        const opened = await openPlanChange(nodePlatform(), TEST_KEY, TEST_LINK, id, sealed);
        if (opened.kind !== "ok") throw new Error(opened.kind);
        return opened.change;
      }),
    );
  return { waiting, call: (name: string, args: Record<string, unknown>) => callTool(handle, name, args) };
}

describe("update_flashcards", () => {
  it("queues new, rewritten and deleted notes with the deck's new name as one change the app reads back", async () => {
    const { call, waiting } = await world();
    const result = await call("update_flashcards", {
      deck: "deck-mathe",
      cards: "# Optimierung\nWas ist L? :: Die Lagrangefunktion ^k00000a\nWas ist λ? ::: Der Schattenpreis",
      delete: "^k00000c",
      title: "Mathe 3",
    });
    expect(result.structuredContent).toMatchObject({
      status: "queued",
      deck: { id: "deck-mathe", name: "Mathe Kapitel 3", new_name: "Mathe 3" },
      added: 1,
      rewritten: 1,
      deleted: 1,
      waiting: 1,
    });
    expect(await waiting()).toEqual([
      {
        v: 1,
        cards: {
          deck: "deck-mathe",
          title: "Mathe 3",
          chapters: ["Optimierung"],
          notes: [
            ["k00000a", "basic", "Was ist L?", "Die Lagrangefunktion", 0],
            [null, "reversed", "Was ist λ?", "Der Schattenpreis", 0],
          ],
          remove: ["k00000c"],
        },
      },
    ]);
  });

  it("stores nothing for a note of another deck, a lost line, a note named twice, or nothing to change", async () => {
    const { call, waiting } = await world();
    const refused = async (args: Record<string, unknown>) =>
      errorOf(await call("update_flashcards", { deck: "deck-mathe", ...args }));
    expect(await refused({ cards: "a :: b ^k00000d" })).toMatchObject({ code: "unknown_note" });
    expect(await refused({ delete: "k00000d" })).toMatchObject({ code: "unknown_note" });
    expect(await refused({ cards: "nur Text" })).toMatchObject({ code: "invalid_argument", lines: [{ line: 1 }] });
    // Taken as read, it would leave "Kapitel" of the student's "2. Kapitel".
    const unclear = await refused({ cards: "neu :: new\n2. Kapitel :: Optimierung ^k00000a" });
    expect(unclear).toMatchObject({ code: "invalid_argument", lines: [{ line: 2 }] });
    expect(JSON.stringify(unclear)).toContain("write four lines");
    expect((await refused({ cards: "a :: b ^k00000a", delete: "k00000a" })).message).toContain("both");
    expect((await refused({})).message).toBe("Nothing to change.");
    expect((await refused({ delete: "k00000c-r" })).message).toContain("not a note id");
    expect(await refused({ deck: "deck-nope", title: "x" })).toMatchObject({ code: "unknown_deck" });
    expect((await refused({ deck: "deck-mathe,deck-alt", title: "x" })).message).toContain("One deck");
    expect(await waiting()).toEqual([]);
  });

  it("says when a deck is too long to check every id, and still adds to one the upload left out", async () => {
    const long = longDeck("deck-lang", 1_200);
    const cards = { ...CARDS, decks: [long.deck], notes: long.notes, states: new Map(), reviews: [] };
    const { call } = await world(cards);
    const far = await call("update_flashcards", { deck: "deck-lang", delete: "kzzzzzz" });
    expect(far.structuredContent).toMatchObject({ status: "queued", unchecked: 1 });
    const left = await world(cards, { maxBytes: 1_000 });
    expect(errorOf(await left.call("update_flashcards", { deck: "deck-lang", delete: "k000001" })).code).toBe(
      "not_available",
    );
    const added = await left.call("update_flashcards", { deck: "deck-lang", cards: "neu :: new" });
    expect(added.structuredContent).toMatchObject({ status: "queued", added: 1 });
  });
});

describe("send_flashcards on such a link", () => {
  it("queues several decks side by side, longer than an older app takes, and a resend once", async () => {
    const { call, waiting } = await world();
    const cards = Array.from({ length: 700 }, (_, i) => `Wort ${i} :: word number ${i}`).join("\n");
    const first = await call("send_flashcards", { title: "Vokabeln", cards });
    expect(first.structuredContent).toMatchObject({ status: "queued", deck: { notes: 700 } });
    expect((await call("send_flashcards", { title: "Vokabeln", cards })).structuredContent?.status).toBe("unchanged");
    await call("send_flashcards", { title: "Zweiter", cards: "a :: b" });
    expect((await waiting()).map((change) => change.newDeck?.title)).toEqual(["Vokabeln", "Zweiter"]);
    for (let i = 0; i < CARD_QUEUE.entries - 2; i++) await call("send_flashcards", { title: `D${i}`, cards: "a :: b" });
    expect(errorOf(await call("send_flashcards", { title: "Voll", cards: "a :: b" })).code).toBe("changes_waiting");
  });

  it("seals a text at the caps within what one change may take", async () => {
    const { call } = await world();
    let seed = 7;
    const word = () => ((seed = (seed * 48_271) % 2_147_483_647), seed.toString(36));
    // Harder to compress than any real deck: random letters.
    const cards = Array.from({ length: 640 }, () => `${word()} ${word()} ${word()} :: ${word()} ${word()}`).join("\n");
    const result = await call("send_flashcards", { title: "Zufall", cards: cards.slice(0, 31_900) });
    if (result.isError) expect(errorOf(result).message).toContain(`${MAX_SEALED_CHANGE_BYTES}`);
    else expect(result.structuredContent?.status).toBe("queued");
  });
});
