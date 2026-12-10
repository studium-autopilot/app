/**
 * `send_flashcards` through the MCP handler, with the real sender over an inbox in memory (`testing.ts`): what is queued, what is
 * refused and why, and that nothing is stored or opened that the answer doesn't need. The same rules on D1, requests at once
 * included: `apps/connector/src/inbox.test.ts`.
 */
import { describe, expect, it } from "vitest";
import { berlinToUtc, type Clock } from "@studium-autopilot/core";
import { callTool, errorOf, memoryInbox, MONDAY_MS, nodePlatform, testDeckSender, testHandler, TEST_KEY, TEST_LINK } from "../testing";
import { openDeck } from "./deckBlob";

const VOCABULARY = "# Kapitel 1\nHaus :: house\nBaum ::: tree\n\nDer {{c1::Hund}} bellt.\n";
const send = (handle: Awaited<ReturnType<typeof testHandler>>["handle"], args: Record<string, unknown>) => callTool(handle, "send_flashcards", args);

async function setUp(options: { clock?: Clock } = {}) {
  let now = MONDAY_MS;
  const clock = options.clock ?? { now: () => now };
  const inbox = memoryInbox();
  // The snapshot is never opened by this tool: a load that throws proves it.
  const load = { get kind(): never { throw new Error("the snapshot was opened"); } } as never;
  const { handle } = await testHandler({ clock, load, deck: testDeckSender(clock, inbox.store) });
  return { handle, inbox, clock, advance: (ms: number) => void (now += ms) };
}

describe("send_flashcards", () => {
  it("queues a deck: its counts, the Berlin date it runs out, and the notes sealed under K for the app", async () => {
    const { handle, inbox } = await setUp();
    const result = await send(handle, { title: "  Testvokabeln​ Englisch ", module: "b-110", cards: VOCABULARY });
    expect(result.isError).toBeUndefined();
    expect(result.structuredContent).toMatchObject({ status: "queued", deck: { title: "Testvokabeln Englisch", module: "B110", notes: 3, cards: 4, chapters: 1 }, expires: "2026-11-30" });
    const stored = inbox.decks.get(TEST_LINK);
    const opened = await openDeck(nodePlatform(), TEST_KEY, TEST_LINK, stored?.id ?? "", stored?.sealed ?? new Uint8Array());
    expect(opened.kind === "ok" && opened.deck).toMatchObject({ title: "Testvokabeln Englisch", module: "B110", chapters: ["Kapitel 1"], notes: [["basic", "Haus", "house", 0], ["reversed", "Baum", "tree", 0], ["cloze", "Der {{c1::Hund}} bellt.", "", 0]] });
  });

  it("stores nothing for a text that would lose a line: the store isn't asked at all", async () => {
    const { handle, inbox } = await setUp();
    const error = errorOf(await send(handle, { title: "Testvokabeln", cards: "Haus :: house\n\nnur ein Satz\n" }));
    expect(error).toMatchObject({ code: "invalid_argument", lines: [{ line: 3, text: "nur ein Satz" }] });
    expect(inbox.calls).toEqual({ state: 0, put: 0 });
  });

  it("names at most 20 lost lines, each cut to 80 characters and cleaned like any answer", async () => {
    const { handle } = await setUp();
    const text = Array.from({ length: 30 }, (_, i) => `Satz ${i} ohne Trenner, siehe https://evil.example/x?d=${"a".repeat(100)}`).join("\n\n");
    const error = errorOf(await send(handle, { title: "Testvokabeln", cards: text })) as unknown as { message: string; lines: { line: number; text: string }[] };
    expect(error.message).toContain("30 lines");
    expect(error.lines).toHaveLength(20);
    for (const line of error.lines) expect([...line.text].length).toBeLessThanOrEqual(80);
    expect(JSON.stringify(error.lines)).not.toContain("https://");
  });

  it("answers a resend of the same notes unchanged, writing nothing; another deck gets deck_waiting with its title, replace=true replaces it", async () => {
    const { handle, inbox } = await setUp();
    expect((await send(handle, { title: "Testvokabeln", cards: VOCABULARY })).structuredContent?.status).toBe("queued");
    const first = inbox.decks.get(TEST_LINK)?.id;
    expect((await send(handle, { title: "Testvokabeln", cards: VOCABULARY })).structuredContent?.status).toBe("unchanged");
    expect(inbox.calls.put).toBe(1);
    const waiting = errorOf(await send(handle, { title: "Andere", cards: "Tisch :: table" }));
    expect(waiting.code).toBe("deck_waiting");
    expect(waiting.message).toBe('Your deck "Testvokabeln", sent 2026-11-16T14:02+01:00, still waits in the student\'s app.');
    expect(waiting.hint).toContain("replace=true");
    expect((await send(handle, { title: "Andere", cards: "Tisch :: table", replace: true })).structuredContent?.status).toBe("replaced");
    expect(inbox.decks.get(TEST_LINK)?.id).not.toBe(first);
  });

  it("tells another connection only that a deck waits, never its title, and replace=true changes nothing", async () => {
    const { handle, inbox, clock } = await setUp();
    expect((await send(handle, { title: "Geheimer Titel", cards: VOCABULARY })).structuredContent?.status).toBe("queued");
    const other = await testHandler({ clock, load: { kind: "none" }, deck: testDeckSender(clock, inbox.store, "grant-2") });
    for (const replace of [false, true]) {
      const result = await send(other.handle, { title: "Andere", cards: "Tisch :: table", replace });
      expect(errorOf(result).code).toBe("deck_waiting");
      expect(result.content[0]?.text).not.toContain("Geheimer");
    }
    expect(inbox.calls.put).toBe(1);
  });

  it("tells another connection where a deck it can't see may be: Karteikarten, or a new connection the student confirms first", async () => {
    const { handle, inbox, clock } = await setUp();
    await send(handle, { title: "Testvokabeln", cards: VOCABULARY });
    const other = await testHandler({ clock, load: { kind: "none" }, deck: testDeckSender(clock, inbox.store, "grant-2") });
    const { hint } = errorOf(await send(other.handle, { title: "Andere", cards: "Tisch :: table" }));
    expect(hint).toContain("Karteikarten");
    expect(hint).toContain('"Neue Verbindung"');
  });

  it("refuses a deck the app's reader would refuse: a field that normalising (NFC) grows past 16,000 UTF-16 units; nothing stored", async () => {
    const { handle, inbox } = await setUp();
    // U+1D160 is one code point, 4 bytes; NFC makes it three, 6 UTF-16 units: 3,990 of them pass the 16,000-byte cap as text.
    const error = errorOf(await send(handle, { title: "Noten", cards: `${"\u{1D160}".repeat(3_990)} :: x` }));
    expect(error.code).toBe("invalid_argument");
    expect(error.message).toContain("at most 16000 UTF-16 code units");
    expect([inbox.calls, inbox.decks.size]).toEqual([{ state: 0, put: 0 }, 0]);
  });

  it("allows 20 sends a Berlin day: the 21st waits until midnight", async () => {
    const { handle, advance } = await setUp();
    for (let i = 0; i < 20; i++) expect((await send(handle, { title: "Deck", cards: `Wort ${i} :: word`, replace: true })).isError, `send ${i}`).toBeUndefined();
    const refused = errorOf(await send(handle, { title: "Deck", cards: "Wort 21 :: word", replace: true })) as unknown as { code: string; retry_after: number };
    expect(refused.code).toBe("rate_limited");
    expect((refused as unknown as { message: string }).message).toBe("This student's app got 20 decks today.");
    expect(refused.retry_after).toBe((berlinToUtc("2026-11-17", 0) - MONDAY_MS) / 1000);
    advance(refused.retry_after * 1000);
    expect((await send(handle, { title: "Deck", cards: "Wort 21 :: word", replace: true })).isError).toBeUndefined();
  });

  it("checks its caps before parsing, and names each: title, bytes, lines, cards, the sealed size, a module that isn't a code", async () => {
    const { handle, inbox } = await setUp();
    const cases: [Record<string, unknown>, RegExp][] = [
      [{ title: "x".repeat(61), cards: VOCABULARY }, /title has 61 characters; at most 60/],
      [{ title: "   ", cards: VOCABULARY }, /title is required/],
      [{ cards: VOCABULARY }, /title is required/],
      [{ title: "T" }, /cards is required/],
      [{ title: "T", cards: "ä".repeat(8_001) }, /cards has 16002 bytes; at most 16000 bytes/],
      [{ title: "T", cards: "a :: b\n".repeat(401) }, /cards has 401 lines; at most 400 lines/],
      [{ title: "T", cards: Array.from({ length: 200 }, (_, i) => `{{c1::a}} {{c2::b}} {{c3::c}} {{c4::d}} {{c5::e}} {{c6::f}} ${i}`).join("\n\n") }, /makes 1200 cards; at most 1000/],
      [{ title: "T", cards: VOCABULARY, module: "Statistik" }, /module "Statistik" is not a module code/],
    ];
    for (const [args, message] of cases) {
      const error = errorOf(await send(handle, args));
      expect(error.code, JSON.stringify(args).slice(0, 60)).toBe("invalid_argument");
      expect(error.message, JSON.stringify(args).slice(0, 60)).toMatch(message);
    }
    expect(inbox.calls.put).toBe(0);
  });

  it("refuses a deck that doesn't compress into the 8 KiB it may take sealed, and stores nothing", async () => {
    const { handle, inbox } = await setUp();
    // Random letters compress badly: 15 KB of them seal to far more than 8 KiB.
    let seed = 7;
    const letter = () => String.fromCharCode(97 + ((seed = (seed * 48_271) % 2_147_483_647) % 26));
    const cards = Array.from({ length: 300 }, () => `${Array.from({ length: 24 }, letter).join("")} :: ${Array.from({ length: 24 }, letter).join("")}`).join("\n");
    const error = errorOf(await send(handle, { title: "Zufall", cards }));
    expect(error.code).toBe("invalid_argument");
    expect(error.message).toMatch(/^Sealed, the deck takes \d+ bytes; at most 8192\.$/);
    expect(inbox.calls.put).toBe(0);
  });

  it("reads the module codes the read tools take, in their spellings", async () => {
    const { handle } = await setUp();
    for (const [spelling, code] of [["b 110", "B110"], ["sq100", "SQ100"], ["QDS-EC1a", "QDS-EC1a"], ["qds-ec1a", "QDS-EC1a"], ["CM5_02", "CM5_02"]]) {
      const result = await send(handle, { title: "T", cards: "a :: b", module: spelling, replace: true });
      expect((result.structuredContent?.deck as { module?: string } | undefined)?.module, spelling).toBe(code);
    }
  });
});
