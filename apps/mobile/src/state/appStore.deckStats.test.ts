/**
 * Each deck's statistics and the paused decks go to the assistant only once the student was told: a new link from its first upload
 * (its consent names them), a link made under 1.0.0's consent only after the one-time notice was OK'd. Before that its snapshot is
 * what 1.0.0 sent for the same data.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { openSnapshot } from "@studium-autopilot/connector";
import { fromBase64url } from "@studium-autopilot/connector/client";
import type { AgentSnapshot } from "@studium-autopilot/core";
import { openNodeDb } from "../data/testing/nodeDb";
import { closeStore, closeStores, DEMO_REFRESH_TEST_MS, FIRST_REFRESH_MS, MINUTE, NOON, open, platform } from "./testing/connectorStore";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });

afterEach(closeStores);

type Opened = Awaited<ReturnType<typeof open>>;

/** The demo student with a deck of their own and a paused one, then linked: the first upload done. */
async function linkedWithDecks(): Promise<Opened> {
  const opened = await open();
  const { store } = opened;
  await store.actions.saveUniLogin("demo", "x");
  await vi.waitFor(() => expect(store.getSnapshot().connections.refresh).toMatchObject({ running: false, lastSuccessAt: NOON }), { timeout: FIRST_REFRESH_MS });
  await store.actions.addDeck({ title: "Statistik", moduleCode: "S110" });
  const paused = await store.actions.addDeck({ title: "Pausiert", moduleCode: null });
  await store.actions.updateDeck(paused, { paused: true });
  const outcome = await store.actions.connectAssistant();
  if (outcome.kind !== "code") throw new Error(`no code: ${JSON.stringify(outcome)}`);
  return opened;
}

/** The last snapshot the server got, opened with the link's K as the server opens it. */
async function lastUpload({ server, env }: Pick<Opened, "server" | "env">): Promise<AgentSnapshot> {
  const link = server.requests.find((request) => request.method === "POST" && request.url.endsWith("/v1/link"));
  const key = fromBase64url((JSON.parse(link?.body as string) as { key: string }).key) as Uint8Array;
  const stored = JSON.parse((await env.secrets.get("connector.link")) ?? "{}") as { id: string };
  const put = server.requests.filter((request) => request.method === "PUT" && request.url.endsWith("/v1/snapshot")).at(-1);
  const opened = await openSnapshot(platform, key, stored.id, put?.body as Uint8Array);
  if (opened.kind !== "ok") throw new Error(`not opened: ${opened.kind}`);
  return opened.snapshot;
}

const puts = (server: Opened["server"]) => server.routes().filter((route) => route === "PUT /v1/snapshot").length;
const deckOf = (snapshot: AgentSnapshot, name: string) => snapshot.cards?.decks.find((deck) => deck.name === name);

describe("each deck's statistics for the assistant", () => {
  it("go up with a new link's first upload, the paused deck too", async () => {
    const opened = await linkedWithDecks();
    expect(puts(opened.server)).toBe(1);
    const first = await lastUpload(opened);
    expect(deckOf(first, "Statistik")).toMatchObject({ module: "S110", stats: { cards: { new: 0 } } });
    expect(deckOf(first, "Pausiert")).toMatchObject({ paused: true, stats: { cards: { new: 0 } } });
  });

  it("stay on the device for a link made under 1.0.0's consent until its notice is OK'd, then go with the next upload", async () => {
    const { store, env, server } = await linkedWithDecks();
    await closeStore(store);
    // As 1.0.0 stored the link: no consent version, read as 1.
    const db = openNodeDb(env.dbPath);
    const [row] = await db.all<{ value: string }>("SELECT value FROM device_value WHERE key = 'connector'", []);
    const { consentVersion: _version, ...older } = JSON.parse(row?.value ?? "{}") as Record<string, unknown>;
    await db.run("UPDATE device_value SET value = ? WHERE key = 'connector'", [JSON.stringify(older)]);
    const before = await open({ env, server });
    expect(before.store.getSnapshot().connector.consentNotice).toBe(1);
    before.advance(31 * MINUTE);
    await before.store.actions.addTodo({ text: "Blatt 3 abgeben" });
    await before.store.background();
    expect(puts(server)).toBe(2);
    // What 1.0.0 sent for the same decks: the ones not paused, each with name, module and its cards for today only.
    const told = await lastUpload({ server, env });
    expect(told.cards?.decks.map((deck) => Object.keys(deck).sort())).toEqual(told.cards?.decks.map((deck) => ["due", "name", ...("module" in deck ? ["module"] : [])].sort()));
    expect(deckOf(told, "Statistik")).toEqual({ name: "Statistik", module: "S110", due: 0 });
    expect(deckOf(told, "Pausiert")).toBeUndefined();
    // OK asks the server for the listing (announcing decks from now on); it uploads nothing itself.
    await before.store.actions.consentNoticeSeen();
    expect(puts(server)).toBe(2);
    before.advance(31 * MINUTE);
    await before.store.actions.addTodo({ text: "Blatt 4 abgeben" });
    await before.store.background();
    expect(puts(server)).toBe(3);
    const after = await lastUpload({ server, env });
    expect(deckOf(after, "Statistik")).toMatchObject({ module: "S110", stats: { cards: { new: 0 } } });
    expect(deckOf(after, "Pausiert")).toMatchObject({ paused: true, stats: { cards: { new: 0 } } });
  });
});
