/**
 * What the snapshot carries of the Lernplan, and when it goes up after a change: a link at consent 3 sends the plan's chapter rows,
 * settings and module fields, climbing down the size ladder (`fitChapterRows`) rather than failing; a link below 3 sends exactly
 * what it sent before them and applies nothing; a change applied goes up at once, past the 30 minutes but not the server's minute.
 */
import { randomBytes } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { openSnapshot } from "@studium-autopilot/connector";
import { fromBase64url, PLAN_HEADER, sealSnapshot } from "@studium-autopilot/connector/client";
import { AGENT_PLAN_ROWS, AGENT_PLAN_SEALED_BYTES, type AgentPlan, type AgentSnapshot } from "@studium-autopilot/core";
import { openNodeDb } from "../data/testing/nodeDb";
import { agentSnapshotOf } from "../services/connector/agentInput";
import { closeStore, closeStores, DEMO_REFRESH_TEST_MS, linked, MINUTE, NOON, open, platform } from "./testing/connectorStore";
import { AFTER, BEFORE, fetches, s100 } from "./testing/planStore";
import { until } from "./testing/until";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });

afterEach(closeStores);

type Opened = Pick<Awaited<ReturnType<typeof linked>>, "server" | "env">;

const uploads = (server: Opened["server"]) => server.requests.filter((request) => request.method === "PUT" && request.url.endsWith("/v1/snapshot"));

/** The last snapshot the server got, opened with the link's K as the server opens it, and its sealed size. */
async function lastUpload({ server, env }: Opened): Promise<{ snapshot: AgentSnapshot; bytes: number; announced: boolean }> {
  const link = server.requests.find((request) => request.method === "POST" && request.url.endsWith("/v1/link"));
  const key = fromBase64url((JSON.parse(link?.body as string) as { key: string }).key) as Uint8Array;
  const stored = JSON.parse((await env.secrets.get("connector.link")) ?? "{}") as { id: string };
  const put = uploads(server).at(-1);
  const opened = await openSnapshot(platform, key, stored.id, put?.body as Uint8Array);
  if (opened.kind !== "ok") throw new Error(`not opened: ${opened.kind}`);
  return { snapshot: opened.snapshot, bytes: (put?.body as Uint8Array).length, announced: put?.headers[PLAN_HEADER] === "1" };
}

const rowsOf = (plan: AgentPlan | null) => (plan?.modules ?? []).reduce((sum, m) => sum + (m.chapterList ?? []).reduce((n, c) => n + 1 + (c.parts?.length ?? 0), 0), 0);
const BEFORE_PLAN = ["chapters", "code", "next", "status", "thisWeek", "understood"];

/** The link stored as an older app stored it: consent 2 (decks), or 1.0.0's without a version. */
async function downgrade(dbPath: string, version: 2 | null) {
  const db = openNodeDb(dbPath);
  const [row] = await db.all<{ value: string }>("SELECT value FROM device_value WHERE key = 'connector'", []);
  const { consentVersion: _version, ...older } = JSON.parse(row?.value ?? "{}") as Record<string, unknown>;
  await db.run("UPDATE device_value SET value = ? WHERE key = 'connector'", [JSON.stringify(version === null ? older : { ...older, consentVersion: version })]);
  await db.close();
}

describe("the Lernplan in the snapshot", () => {
  it("carries each module's chapters, ticks and plan fields and the share setting for a new link", async () => {
    const opened = await linked();
    const { snapshot, announced } = await lastUpload(opened);
    expect(announced).toBe(true);
    const s100Rows = snapshot.plan?.modules.find((m) => m.code === "S100");
    expect(s100Rows).toMatchObject({ semester: "WS 2026/27", examEstimated: expect.any(Boolean), chapterList: expect.any(Array) });
    expect(s100Rows?.chapterList?.slice(0, 3).map((c) => [c.id, c.understood ?? false])).toEqual([["1", true], ["2", true], ["3", false]]);
    expect(snapshot.plan?.settings).toEqual({ share: null, used: expect.any(Number) });
  });

  it.each([2, null] as const)("is what it was before plan changes for a link at consent %s, which applies none", async (version) => {
    const first = await linked("plan");
    await closeStore(first.store);
    await downgrade(first.env.dbPath, version);
    const { store, advance } = await open({ env: first.env, server: first.server });
    await store.actions.checkPlanChanges();
    await store.actions.refreshConnections();
    expect([s100(store), fetches(first.server)]).toEqual([BEFORE, 0]);
    advance(31 * MINUTE);
    await store.actions.addTodo({ text: "Blatt 3 abgeben" });
    await store.background();
    expect(uploads(first.server)).toHaveLength(2);
    const { snapshot, announced } = await lastUpload(first);
    expect(announced).toBe(false);
    expect(snapshot.plan?.settings).toBeUndefined();
    expect(snapshot.plan?.modules.map((m) => Object.keys(m).sort())).toEqual(snapshot.plan?.modules.map(() => BEFORE_PLAN));
    // Byte for byte what the app builds without the plan's rows: the same JSON as before them.
    const without = agentSnapshotOf(store.getSnapshot(), version === 2, null);
    expect(JSON.stringify({ ...snapshot, builtAt: 0 })).toBe(JSON.stringify({ ...without, builtAt: 0 }));
  });

  it("climbs down the size ladder when the rows would seal too large, and still goes up", async () => {
    const opened = await linked();
    const { store, server, advance } = opened;
    const seal = (rows: number) => sealSnapshot(platform, new Uint8Array(32), "link", agentSnapshotOf(store.getSnapshot(), true, rows));
    // To-dos of random text, until the snapshot with every row seals past the ladder's limit.
    while ((await seal(AGENT_PLAN_ROWS)).length <= AGENT_PLAN_SEALED_BYTES) {
      for (let i = 0; i < 5; i += 1) await store.actions.addTodo({ text: randomBytes(150).toString("base64") });
    }
    expect((await seal(0)).length).toBeLessThanOrEqual(AGENT_PLAN_SEALED_BYTES);
    const full = rowsOf(agentSnapshotOf(store.getSnapshot(), true, AGENT_PLAN_ROWS).plan);
    advance(31 * MINUTE);
    await store.background();
    expect(uploads(server)).toHaveLength(2);
    expect(store.getSnapshot().connector.problem).toBeNull();
    const { snapshot, bytes } = await lastUpload(opened);
    expect(bytes).toBeLessThanOrEqual(AGENT_PLAN_SEALED_BYTES);
    expect(rowsOf(snapshot.plan)).toBeLessThan(full);
    expect(snapshot.plan?.modules.some((m) => m.chaptersLeftOut)).toBe(true);
    expect(snapshot.plan?.settings).toBeDefined();
  });

  it("goes up right after a change is applied, past the 30 minutes", async () => {
    const opened = await linked("plan");
    const { store, server, advance } = opened;
    advance(2 * MINUTE);
    await store.actions.checkPlanChanges();
    expect([s100(store), uploads(server).length]).toEqual([AFTER, 2]);
    const { snapshot } = await lastUpload(opened);
    expect(snapshot.plan?.modules.find((m) => m.code === "S100")?.chapterList?.[2]).toMatchObject({ id: "3", understood: true });
    expect(snapshot.plan?.settings).toEqual({ share: 60, used: 60 });
    // That upload carried it: the 30 minutes hold again.
    advance(5 * MINUTE);
    await store.actions.addTodo({ text: "Blatt 3 abgeben" });
    await store.background();
    expect(uploads(server)).toHaveLength(2);
  });

  it("applied inside the server's minute after the last upload, goes up once that minute is over, in the foreground", async () => {
    const waits: { ms: number; wake: () => void }[] = [];
    let held = false;
    const sleep = (ms: number) => (held ? new Promise<void>((resolve) => waits.push({ ms, wake: resolve })) : Promise.resolve());
    const { store, server, advance } = await linked("plan", undefined, { sleep });
    held = true;
    // Applied in the minute of the link's first upload: the server would refuse another, so none goes yet.
    await store.actions.checkPlanChanges();
    expect([s100(store), uploads(server).length, waits.map((wait) => wait.ms)]).toEqual([AFTER, 1, [MINUTE]]);
    advance(MINUTE);
    waits.shift()?.wake();
    await until(() => expect(uploads(server)).toHaveLength(2));
    expect(store.getSnapshot().connector.uploadAt).toBe(NOON + MINUTE);
  });

  it("applied inside the server's minute, doesn't go up when the student pressed Trennen while it waited", async () => {
    const waits: (() => void)[] = [];
    let held = false;
    const sleep = () => (held ? new Promise<void>((resolve) => waits.push(resolve)) : Promise.resolve());
    const { store, server, advance } = await linked("plan", undefined, { sleep });
    held = true;
    await store.actions.checkPlanChanges();
    expect(waits).toHaveLength(1);
    await store.actions.disconnectAll();
    advance(MINUTE);
    waits.shift()?.();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect([uploads(server).length, store.getSnapshot().connector.linked]).toEqual([1, false]);
  });

  it("applied inside the server's minute while the app went to the background, goes with the next contact", async () => {
    const waits: (() => void)[] = [];
    let held = false;
    let foreground = true;
    const sleep = () => (held ? new Promise<void>((resolve) => waits.push(resolve)) : Promise.resolve());
    const { store, server, advance } = await linked("plan", undefined, { sleep, inForeground: () => foreground });
    held = true;
    await store.actions.checkPlanChanges();
    foreground = false;
    advance(MINUTE);
    waits.shift()?.();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(uploads(server)).toHaveLength(1);
    await store.background();
    expect(uploads(server)).toHaveLength(2);
  });
});
