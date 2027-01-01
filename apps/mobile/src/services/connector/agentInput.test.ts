import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { openSnapshot, webPlatform, type WebGlobals } from "@studium-autopilot/connector";
import { MAX_SNAPSHOT_BYTES, sealSnapshot } from "@studium-autopilot/connector/client";
import { parseAgentSnapshot, type Clock, type PointsScale } from "@studium-autopilot/core";
import { createAppStore, type AppStoreHandle } from "../../state/appStore";
import { createTestEnvironment } from "../testing/nodeDeps";
import { agentDocuments, agentSnapshotOf } from "./agentInput";
import { DEMO_REFRESH_TEST_MS, FIRST_REFRESH_MS } from "../../state/testing/connectorStore";

// The demo's first refresh takes minutes when the machine is busy.
vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });

const NOON: Clock = { now: () => Date.UTC(2026, 10, 11, 11, 0) };
const PASSWORD = "Igel42-geheim";
const CARD_FRONT = "Was misst die Varianz?";
const CARD_BACK = "die mittlere quadratische Abweichung";

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

/** The demo student after the first refresh, with a deck of their own and a to-do. */
async function demo() {
  const env = createTestEnvironment();
  const store = createAppStore(env.deps(NOON));
  stores.push(store);
  await store.ready;
  await store.actions.account.saveUniLogin("demo", PASSWORD);
  await vi.waitFor(
    () => expect(store.getSnapshot().connections.refresh).toMatchObject({ running: false, lastSuccessAt: NOON.now() }),
    { timeout: FIRST_REFRESH_MS },
  );
  const deckId = await store.actions.learning.addDeck({ title: "Statistik", moduleCode: "S110" });
  await store.actions.learning.addNote(deckId, { kind: "basic", front: CARD_FRONT, back: CARD_BACK });
  await store.actions.study.addTodo({ text: "Blatt 3 abgeben", moduleCode: "S110" });
  return store;
}

describe("the snapshot the assistant reads", () => {
  it("is a valid v1 snapshot with the app's parts, and nothing the consent sheet leaves out", async () => {
    const store = await demo();
    const agent = agentSnapshotOf(store.getSnapshot(), { stats: true });
    expect(parseAgentSnapshot(JSON.parse(JSON.stringify(agent))).kind).toBe("ok");
    expect(agent.status).toMatchObject({ lastRefreshAt: NOON.now(), uniLogin: "verified" });
    expect(agent.todos).toContainEqual({ text: "Blatt 3 abgeben", module: "S110", done: false });
    expect(agent.cards?.decks).toContainEqual(expect.objectContaining({ name: "Statistik", module: "S110", due: 1 }));
    expect(agent.cards?.due.new).toBeGreaterThanOrEqual(1);
    expect(agent.documents?.files.length).toBeGreaterThan(0);
    expect(agent.omitted).toBeUndefined();
    const text = JSON.stringify(agent);
    for (const secret of [PASSWORD, CARD_FRONT, CARD_BACK, '"demo"']) expect(text).not.toContain(secret);

    // A problem only the app knows never costs the whole upload.
    const shown = store.getSnapshot();
    const refresh = { ...shown.connections.refresh, problem: "folder-gone" as const };
    const gone = agentSnapshotOf({ ...shown, connections: { ...shown.connections, refresh } }, { stats: true });
    expect(parseAgentSnapshot(JSON.parse(JSON.stringify(gone))).kind).toBe("ok");
  });

  it("seals well below the server's 64 KB", async () => {
    const store = await demo();
    const platform = webPlatform(globalThis as unknown as WebGlobals);
    const sealed = await sealSnapshot(
      platform,
      new Uint8Array(32),
      "link",
      agentSnapshotOf(store.getSnapshot(), { stats: true }),
    );
    expect(sealed.length).toBeLessThan(MAX_SNAPSHOT_BYTES / 2);
  });

  it("carries a deck's statistics after learning, and no card's text, as the server opens the sealed snapshot", async () => {
    const store = await demo();
    const deckId = store.getSnapshot().learning.decks.find((row) => row.deck.title === "Statistik")?.deck.id as string;
    const session = await store.actions.learning.startLearning({ deckId });
    await session.answer(3, 5_000);
    session.close();
    const platform = webPlatform(globalThis as unknown as WebGlobals);
    const key = new Uint8Array(32).fill(7);
    const sealed = await sealSnapshot(platform, key, "link", agentSnapshotOf(store.getSnapshot(), { stats: true }));
    const opened = await openSnapshot(platform, key, "link", sealed);
    if (opened.kind !== "ok") throw new Error(`not opened: ${opened.kind}`);
    const deck = opened.snapshot.cards?.decks.find((candidate) => candidate.name === "Statistik");
    expect(deck?.stats).toMatchObject({
      cards: { new: 0, learning: 1 },
      ratings: { days7: { total: 1, correct: 1 } },
      lastDay: "2026-11-11",
    });
    const text = JSON.stringify(opened.snapshot);
    for (const secret of [PASSWORD, CARD_FRONT, CARD_BACK]) expect(text).not.toContain(secret);
  });

  it("chooses the plan's share from a Zielnote in Punkten by its German grade", async () => {
    const store = await demo();
    const snapshot = store.getSnapshot();
    // An invented points scale whose table makes 14 Punkte a 1,0.
    const points: PointsScale = {
      kind: "points",
      max: 18,
      passedFrom: 4,
      decimals: 2,
      toGrade: [
        { from: 14, grade: 1.0 },
        { from: 4, grade: 4.0 },
        { from: 0, grade: 5.0 },
      ],
    };
    const withTarget = (grades: typeof snapshot.study.catalog.grades) => ({
      ...snapshot,
      study: {
        ...snapshot.study,
        catalog: { ...snapshot.study.catalog, grades },
        profile: { ...snapshot.study.profile, targetGrade: 14 },
      },
    });
    // 14 Punkte are a 1,0, which plans with 60 %; taken as a German grade, 14 is none, and the plan falls back to 70 %.
    expect(agentSnapshotOf(withTarget(points), { stats: true }, { rows: 40, reach: "wide" }).plan?.settings).toEqual({
      share: null,
      used: 60,
    });
    expect(
      agentSnapshotOf(withTarget(snapshot.study.catalog.grades), { stats: true }, { rows: 40, reach: "wide" }).plan
        ?.settings,
    ).toEqual({
      share: null,
      used: 70,
    });
  });

  it("has no documents without a uni login", () => {
    const documents = { newFiles: [], changes: [], coursePages: [], modules: [] } as unknown as Parameters<
      typeof agentDocuments
    >[0];
    expect(agentDocuments(documents, false, "2026-11-11")).toBeNull();
    expect(agentDocuments(documents, true, "2026-11-11")).toEqual({ files: [], items: [], coursePages: [] });
  });

  it("hashes to the same content when only the build time moves", async () => {
    const store = await demo();
    const { hashedContent } = await import("./contactPlan");
    const first = agentSnapshotOf(store.getSnapshot(), { stats: true });
    const later = { ...first, builtAt: first.builtAt + 60_000 };
    const hash = (value: string) => createHash("sha256").update(value).digest("hex");
    expect(hash(hashedContent(later))).toBe(hash(hashedContent(first)));
  });
});
