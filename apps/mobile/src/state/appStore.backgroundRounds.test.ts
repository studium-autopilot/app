import { afterEach, describe, expect, it } from "vitest";
import { ROUND_BUDGET_MS, TASK_LIMIT_MS } from "../services/backgroundRounds";
import { createTestEnvironment, type TestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreDeps, type AppStoreHandle } from "./appStore";

/** Monday 9 November 2026, 10:00 in Berlin. */
const T0 = Date.UTC(2026, 10, 9, 9, 0);
const MINUTE = 60_000;
/** ILIAS made slow: every look at the clock is this much later. */
const STEP = 500;

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

function open(env: TestEnvironment, clock: { now(): number }, extra: Partial<AppStoreDeps> & { autoRefresh?: boolean } = {}): AppStoreHandle {
  const store = createAppStore({ ...env.deps(clock), autoRefresh: false, inForeground: () => false, ...extra });
  stores.push(store);
  return store;
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 1));
const runs = (store: AppStoreHandle) => store.getSnapshot().connections.refreshRuns;

/** How many documents the demo's first sync downloads when ILIAS is fast. */
async function allDocuments(): Promise<number> {
  const store = open(createTestEnvironment(), { now: () => T0 });
  await store.actions.saveUniLogin("demo", "x");
  await store.actions.refresh();
  return runs(store)[0]?.downloads ?? 0;
}

/**
 * A demo student whose first sync stopped at the foreground budget on a slow ILIAS: documents are left for the background task.
 * `onClock` sees every reading of the clock.
 */
async function documentsLeft(
  onClock: (now: number) => void = () => undefined,
  extra: Partial<AppStoreDeps> = {},
): Promise<{ store: AppStoreHandle; firstDownloads: number }> {
  let now = T0;
  const clock = {
    now: () => {
      now += STEP;
      onClock(now);
      return now;
    },
  };
  const store = open(createTestEnvironment(), clock, extra);
  await store.actions.saveUniLogin("demo", "x");
  await store.actions.refresh();
  const first = runs(store)[0];
  expect(first).toMatchObject({ kind: "user" });
  expect(first?.left).toBeGreaterThan(0);
  return { store, firstDownloads: first?.downloads ?? 0 };
}

describe("the background task's rounds", () => {
  it("go on with the documents that are left after the first 25 seconds, in one line of the log", async () => {
    const all = await allDocuments();
    const { store, firstDownloads } = await documentsLeft();
    await store.backgroundRefresh(new AbortController().signal);
    const [task, ...older] = runs(store);
    expect(older.map((run) => run.kind)).toEqual(["user"]);
    expect(task).toMatchObject({ kind: "background", expired: false });
    // Beyond the first refresh's 25 s, and never past the task's limit (a download in flight is aborted, not waited for).
    expect(task?.ms).toBeGreaterThan(ROUND_BUDGET_MS);
    expect(task?.ms).toBeLessThanOrEqual(TASK_LIMIT_MS + ROUND_BUDGET_MS);
    expect(firstDownloads + (task?.downloads ?? 0)).toBeGreaterThan(firstDownloads);
    expect(firstDownloads + (task?.downloads ?? 0)).toBeLessThanOrEqual(all);
  }, 180_000);

  it("stop once iOS ends the task", async () => {
    const expiry = new AbortController();
    let endAt = Number.POSITIVE_INFINITY;
    const { store } = await documentsLeft((now) => {
      if (now > endAt) expiry.abort();
    });
    // iOS ends the task 40 s after it started, after the first refresh's 25 s.
    endAt = (runs(store)[0]?.startedAt ?? T0) + (runs(store)[0]?.ms ?? 0) + 40_000;
    await store.backgroundRefresh(expiry.signal);
    const [task] = runs(store);
    expect(task).toMatchObject({ kind: "background", expired: true });
    expect(task?.ms).toBeLessThan(ROUND_BUDGET_MS + 40_000);
    expect(runs(store)).toHaveLength(2);
  }, 180_000);

  it("don't start when the first refresh left nothing", async () => {
    const env = createTestEnvironment();
    const fast = open(env, { now: () => T0 });
    await fast.actions.saveUniLogin("demo", "x");
    await fast.actions.refresh();
    await fast.close();
    stores.splice(stores.indexOf(fast), 1);
    let now = T0 + 120 * MINUTE;
    const store = open(env, { now: () => (now += 10) });
    await store.backgroundRefresh(new AbortController().signal);
    const [task] = runs(store);
    expect(task).toMatchObject({ kind: "background", expired: false });
    expect(task?.left).toBeUndefined();
    expect(task?.ms).toBeLessThan(25_000);
  }, 60_000);
});

describe("a round and the other refreshes", () => {
  it("a pull during a round waits for it and is a full refresh, and no round follows", async () => {
    const { store } = await documentsLeft();
    const task = store.backgroundRefresh(new AbortController().signal);
    // The first refresh is in the log and a round runs.
    while (!(runs(store)[0]?.kind === "background" && store.getSnapshot().connections.refresh.running)) await tick();
    await store.actions.refresh();
    await task;
    const [pull, background] = runs(store);
    expect(pull).toMatchObject({ kind: "user" });
    // The feeds are read only by a full refresh, never by a round of the documents.
    expect(pull?.feeds).toBeDefined();
    expect(background).toMatchObject({ kind: "background" });
    expect(runs(store)).toHaveLength(3);
  }, 180_000);

  it("closing the store during a round ends the rounds: the close waits for that round only", async () => {
    const errors: string[] = [];
    const { store } = await documentsLeft(undefined, { onError: (_error, step) => errors.push(step) });
    const task = store.backgroundRefresh(new AbortController().signal);
    while (!(runs(store)[0]?.kind === "background" && store.getSnapshot().connections.refresh.running)) await tick();
    // From here on, every refresh that starts.
    let running = true;
    let started = 0;
    store.subscribe(() => {
      const now = store.getSnapshot().connections.refresh.running;
      if (now && !running) started++;
      running = now;
    });
    stores.splice(stores.indexOf(store), 1);
    await store.close();
    await expect(task).resolves.toBeUndefined();
    expect(errors).toEqual([]);
    expect(started).toBe(0);
    expect(runs(store)[0]?.left).toBeGreaterThan(0);
  }, 180_000);
});

describe("the Windows app while its window stays open", () => {
  it("refreshes on its own when the last refresh is 15 minutes old, without a foreground", async () => {
    const env = createTestEnvironment();
    let now = T0;
    const store = open(env, { now: () => now }, { autoRefresh: true, noBackgroundRefresh: true, refreshWhileOpenEveryMs: 20 });
    await store.actions.completeOnboarding({ studyStart: "WS 2026/27", track: "economics" });
    await store.actions.refresh();
    const kinds = () => runs(store).map((run) => run.kind);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(kinds()).toEqual(["user"]);
    now += 16 * MINUTE;
    const deadline = Date.now() + 10_000;
    while (kinds().length < 2 && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 20));
    expect(kinds()).toEqual(["auto", "user"]);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(kinds()).toEqual(["auto", "user"]);
  }, 30_000);
});
