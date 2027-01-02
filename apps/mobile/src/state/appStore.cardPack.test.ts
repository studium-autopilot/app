/** The flashcards the app uploads for the student's assistant (`services/connector/cardPack.ts`, consent 8). */
import { fromBase64url, MAX_CARD_PACK_BYTES } from "@studium-autopilot/connector/client";
import { deriveAgentCard } from "@studium-autopilot/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { openCardPack } from "../../../../packages/connector/src/cards/readCardPack";
import { TEXT_HEAD_BYTES } from "../../../../packages/connector/src/text/readTextPack";
import { WEB_DELETED_DECK } from "../native/webConnectorPlan";
import { cardPackLine } from "../screens/settings/assistantText";
import { keepOrder } from "../services/connector/cardPack";
import {
  atConsent,
  closeStore,
  closeStores,
  DEMO_REFRESH_TEST_MS,
  linked,
  MINUTE,
  NOON,
  open,
  platform,
} from "./testing/connectorStore";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });
afterEach(closeStores);

type Linked = Pick<Awaited<ReturnType<typeof linked>>, "store" | "server" | "env">;
const puts = ({ server }: Linked) =>
  server.requests.filter((request) => request.method === "PUT" && request.url.endsWith("/v1/cards"));
const sent = (link: Linked, times: number) =>
  vi.waitFor(() => expect(puts(link)).toHaveLength(times), { timeout: 20_000 });
/** The Daten row says what came of the last pack. */
const answered = ({ store }: Linked) =>
  vi.waitFor(() => {
    const { cards } = store.getSnapshot().connector;
    expect(cards?.at ?? cards?.problem ?? null).not.toBeNull();
    return cards!;
  });

/** The pack as the server opens it: with the K and link id the app linked with. */
async function opened(link: Linked, pack: Uint8Array) {
  const made = link.server.requests.find((request) => request.method === "POST" && request.url.endsWith("/v1/link"));
  const { key } = JSON.parse(made?.body as string) as { key: string };
  const { id } = JSON.parse((await link.env.secrets.get("connector.link")) ?? "{}") as { id: string };
  return openCardPack(platform, fromBase64url(key) as Uint8Array, id, {
    size: pack.length,
    uploaded: NOON,
    head: pack.slice(0, TEXT_HEAD_BYTES),
    read: async (at: number, length: number) => pack.slice(at, at + length),
  });
}

describe("the flashcards for the assistant", () => {
  it("go with a new link: every deck's cards with their text, sealed under K", async () => {
    const link = await linked();
    await sent(link, 1);
    const pack = puts(link)[0]?.body as Uint8Array;
    expect(pack.length).toBeLessThanOrEqual(MAX_CARD_PACK_BYTES);
    const read = await opened(link, pack);
    if (!read) throw new Error("the pack doesn't open under the link's K");
    expect(read.index.decks.map((deck) => [deck.id, deck.notes])).toEqual([
      [WEB_DELETED_DECK, 12],
      ["demo-deck-b180", 10],
    ]);
    const cards = (await read.segments(read.index.segments.map((_, i) => i)))?.flat() ?? [];
    expect(cards.find((card) => card.id === "kds1006")?.text).toEqual({
      kind: "basic",
      front: "Ableitung von $\\ln(x)$",
      back: "$\\frac{1}{x}$",
    });
    expect(new TextDecoder().decode(pack)).not.toContain("Ableitung");
    expect(cardPackLine(await answered(link), "2026-11-11")).toEqual({
      title: "Deine Karteikarten",
      detail: "2 Stapel · gesendet heute 12:00",
      warn: false,
    });
  });

  it("name the due days the app shows, moved before an exam as there", async () => {
    const link = await linked();
    await sent(link, 1);
    await answered(link);
    const shown = () => {
      const { learning } = link.store.getSnapshot();
      const cards = learning.notes(WEB_DELETED_DECK).flatMap((note) => learning.noteCards(note.id));
      return new Map(cards.map((card) => [card.cardId, card.due]));
    };
    const before = shown();
    await link.store.actions.study.addOwnEvent({
      title: "Klausur",
      category: "exam",
      moduleCode: "S100",
      start: "2026-11-14",
    });
    link.advance(10 * MINUTE);
    await link.store.background();
    await sent(link, 2);
    const after = shown();
    expect([...after].some(([id, due]) => due !== before.get(id))).toBe(true);
    const read = await opened(link, puts(link)[1]?.body as Uint8Array);
    const cards = (await read?.segments(read.index.segments.map((_, i) => i)))?.flat() ?? [];
    const ahead = [...after].filter(([, due]) => due !== null);
    expect(ahead.length).toBeGreaterThan(0);
    for (const [id, due] of ahead) {
      const stats = cards.find((card) => card.id === id)!.stats;
      expect(deriveAgentCard(stats, false, NOON + 10 * MINUTE, 4), id).toMatchObject({ due });
    }
  });

  it("go again only once a card changed, and at most every 3 minutes", async () => {
    const link = await linked();
    await sent(link, 1);
    await answered(link);
    link.advance(10 * MINUTE);
    await link.store.foreground();
    await link.store.background();
    expect(puts(link)).toHaveLength(1);
    await link.store.actions.learning.updateDeck(WEB_DELETED_DECK, { title: "Mathe" });
    await link.store.background();
    await sent(link, 2);
    await link.store.actions.learning.updateDeck(WEB_DELETED_DECK, { title: "Mathe 1" });
    link.advance(2 * MINUTE);
    await link.store.background();
    expect(puts(link)).toHaveLength(2);
    link.advance(2 * MINUTE);
    await link.store.background();
    await sent(link, 3);
  });

  it("don't go again after a restart with the same cards, whatever order the database gives their states in", async () => {
    const link = await linked();
    await sent(link, 1);
    await answered(link);
    const session = await link.store.actions.learning.startLearning({ deckId: WEB_DELETED_DECK });
    await session.answer(3, 2_000);
    link.advance(10 * MINUTE);
    await link.store.background();
    await sent(link, 2);
    await closeStore(link.store);
    const again = await open({ env: link.env, server: link.server });
    again.advance(60 * MINUTE);
    await again.store.background();
    expect(puts(again)).toHaveLength(2);
  });

  it("wait for the notice of consent 8 on a link agreed to before it, then go", async () => {
    const before = await linked("cards-off");
    await answered(before);
    const already = puts(before).length;
    const link = await atConsent(before, 7);
    link.advance(25 * 60 * MINUTE);
    await link.store.background();
    expect(puts(link)).toHaveLength(already);
    expect(link.store.getSnapshot().connector.cards).toBeNull();
    await link.store.actions.connector.consentNoticeSeen();
    await sent(link, already + 1);
  });

  it("say so where the server keeps no cards yet, and ask again only a day later", async () => {
    const link = await linked("cards-off");
    const cards = await answered(link);
    expect(cardPackLine(cards, "2026-11-11")).toMatchObject({
      detail: "Auf dem Server noch nicht verfügbar",
      warn: false,
    });
    link.advance(2 * 60 * MINUTE);
    await link.store.background();
    expect(puts(link)).toHaveLength(1);
  });

  it("leave the link alone on a server that doesn't know them (not deployed yet, or rolled back), and wait a day", async () => {
    const link = await linked();
    await sent(link, 1);
    await answered(link);
    const { http } = link.server.deps;
    link.server.deps.http = async (request) => {
      const answer = await http(request);
      return request.url.endsWith("/v1/cards")
        ? { status: 404, body: '{"error":"not_found"}', retryAfter: null }
        : answer;
    };
    link.advance(10 * MINUTE);
    await link.store.actions.learning.updateDeck(WEB_DELETED_DECK, { title: "Mathe" });
    await link.store.background();
    await sent(link, 2);
    await vi.waitFor(() => expect(link.store.getSnapshot().connector.cards?.problem).toBe("off"));
    expect(link.store.getSnapshot().connector.linked).toBe(true);
    link.advance(2 * 60 * MINUTE);
    await link.store.background();
    expect(puts(link)).toHaveLength(2);
  });

  it("keep the decks learnt with last when not all fit, and a paused one last", () => {
    const deck = (id: string, paused = false) => ({ id, title: id, moduleCode: null, paused });
    const note = (id: string, deckId: string) => ({
      id,
      deckId,
      kind: "basic" as const,
      front: "",
      back: "",
      chapter: null,
      position: 0,
    });
    const review = (cardId: string, t: number) => ({ cardId, t, rating: 3 as const });
    const order = keepOrder({
      decks: [deck("never"), deck("paused", true), deck("old"), deck("recent")],
      notes: [note("k1", "old"), note("k2", "recent"), note("k3", "paused")],
      reviews: [review("k1", 1), review("k2-r", 5), review("k3", 9)] as never,
    });
    expect(order).toEqual(["recent", "old", "never", "paused"]);
  });
});
