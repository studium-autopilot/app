/** Core `send_flashcards` tool validation, sealing under K, isolation, replacement and daily cap. */
import { describe, expect, it } from "vitest";
import { berlinToUtc } from "@studium-autopilot/core";
import {
  callTool,
  errorOf,
  memoryInbox,
  MONDAY_MS,
  nodePlatform,
  testDeckSender,
  testHandler,
  TEST_KEY,
  TEST_LINK,
} from "../testing";
import { openDeck } from "./deckBlob";

const VOCABULARY = "# Kapitel 1\nHaus :: house\nBaum ::: tree\n\nDer {{c1::Hund}} bellt.\n";
const send = (handle: Awaited<ReturnType<typeof testHandler>>["handle"], args: Record<string, unknown>) =>
  callTool(handle, "send_flashcards", args);

async function setUp() {
  let now = MONDAY_MS;
  const clock = { now: () => now };
  const inbox = memoryInbox();
  const load = {
    get kind(): never {
      throw new Error("snapshot opened");
    },
  } as never;
  const { handle } = await testHandler({ clock, load, deck: testDeckSender(clock, inbox.store) });
  return { handle, inbox, clock, advance: (ms: number) => void (now += ms) };
}

describe("send_flashcards", () => {
  it("queues a deck sealed under K, answers resend unchanged, and supports replace=true", async () => {
    const { handle, inbox } = await setUp();
    const res = await send(handle, { title: "  Testvokabeln\u200b Englisch ", module: "b-110", cards: VOCABULARY });
    expect(res.isError).toBeUndefined();
    expect(res.structuredContent).toMatchObject({
      status: "queued",
      deck: { title: "Testvokabeln Englisch", module: "B110", notes: 3, cards: 4 },
      expires: "2026-11-30",
    });
    const stored = inbox.decks.get(TEST_LINK)!;
    const opened = await openDeck(nodePlatform(), TEST_KEY, TEST_LINK, stored.id, stored.sealed);
    expect(opened.kind === "ok" && opened.deck.title).toBe("Testvokabeln Englisch");
    expect(
      (await send(handle, { title: "Testvokabeln Englisch", module: "B110", cards: VOCABULARY })).structuredContent
        ?.status,
    ).toBe("unchanged");
    expect(errorOf(await send(handle, { title: "Andere", cards: "Tisch :: table" })).code).toBe("deck_waiting");
    expect(
      (await send(handle, { title: "Andere", cards: "Tisch :: table", replace: true })).structuredContent?.status,
    ).toBe("replaced");
  });

  it("hides another connection's waiting deck title and blocks cross-connection replace", async () => {
    const { handle, inbox, clock } = await setUp();
    await send(handle, { title: "Geheimer Titel", cards: VOCABULARY });
    const other = await testHandler({
      clock,
      load: { kind: "none" },
      deck: testDeckSender(clock, inbox.store, "grant-2"),
    });
    const refused = await send(other.handle, { title: "Andere", cards: "Tisch :: table", replace: true });
    expect(errorOf(refused).code).toBe("deck_waiting");
    expect(refused.content[0]?.text).not.toContain("Geheimer");
    expect(inbox.calls.put).toBe(1);
  });

  it("refuses lost lines, invalid caps/modules, and NFC-expanded fields without touching the store", async () => {
    const { handle, inbox } = await setUp();
    for (const args of [
      { title: "T", cards: "Haus :: house\n\nnur ein Satz\n" },
      { title: "x".repeat(61), cards: VOCABULARY },
      { title: "T", cards: VOCABULARY, module: "Statistik" },
      { title: "Noten", cards: `${"\u{1D160}".repeat(3_990)} :: x` },
    ]) {
      expect(errorOf(await send(handle, args)).code).toBe("invalid_argument");
    }
    expect(inbox.calls).toEqual({ state: 0, put: 0 });
  });

  it("enforces 20 sends per Berlin day", async () => {
    const { handle, advance } = await setUp();
    for (let i = 0; i < 20; i++)
      expect(
        (await send(handle, { title: "Deck", cards: `Wort ${i} :: word`, replace: true })).isError,
      ).toBeUndefined();
    const refused = errorOf(
      await send(handle, { title: "Deck", cards: "Wort 21 :: word", replace: true }),
    ) as unknown as { code: string; retry_after: number };
    expect(refused.code).toBe("rate_limited");
    expect(refused.retry_after).toBe((berlinToUtc("2026-11-17", 0) - MONDAY_MS) / 1000);
    advance(refused.retry_after * 1000);
    expect((await send(handle, { title: "Deck", cards: "Wort 21 :: word", replace: true })).isError).toBeUndefined();
  });
});
