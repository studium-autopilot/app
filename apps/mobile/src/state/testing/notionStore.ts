/** An app store with the stand-in Notion, for the tests of the link (`appStore.notion*.test.ts`). */
import { afterEach, expect, vi } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import type { NotionReturn } from "@studium-autopilot/notion";
import type { NotionFetch } from "../../native/notionHttp";
import { createWebNotion, type WebNotionStart } from "../../native/webNotion";
import type { DataUse } from "../../services/dataUse";
import type { TestEnvironment } from "../../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "../appStore";
import { cloneSeededDemoEnv, DEMO_REFRESH_TEST_MS } from "./connectorStore";

/** Wednesday 11 November 2026, 12:00 in Berlin. */
export const NOON = Date.UTC(2026, 10, 11, 11, 0);
export const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

/** Resolves once no sync runs. */
export const settled = (store: AppStoreHandle) =>
  vi.waitFor(() => expect(store.getSnapshot().notion.running).toBe(false), { timeout: DEMO_REFRESH_TEST_MS });

/** `all`: with the calendar and the to-dos, not the documents alone. */
export async function notionWorld(
  start: WebNotionStart = "up",
  given: { env?: TestEnvironment; standIn?: boolean; all?: boolean; dataUse?: () => DataUse } = {},
) {
  let now = NOON;
  const clock: Clock = { now: () => now };
  const env = given.env ?? (await cloneSeededDemoEnv());
  const returns: NotionReturn[] = [];
  const web = createWebNotion(start, (back) => void returns.push(back));
  /** What happens before a request goes out: a test may hold it here. */
  const hooks: { before: ((url: string, init: RequestInit) => Promise<void> | void) | null } = { before: null };
  const open = async () => {
    const { standIn, fetch, ...others } = web.deps;
    const rest = {
      ...others,
      fetch: (async (url, init) => {
        await hooks.before?.(url, init as RequestInit);
        return fetch(url, init);
      }) satisfies NotionFetch,
    };
    const store = createAppStore({
      ...env.deps(clock),
      ...(given.dataUse ? { dataUse: given.dataUse } : {}),
      notion: given.standIn === false ? rest : { ...rest, ...(standIn ? { standIn } : {}) },
    });
    stores.push(store);
    await store.ready;
    return store;
  };
  const store = await open();
  if (given.all !== false)
    for (const part of ["entries", "tasks"] as const) await store.actions.notion.setNotionPart(part, true);
  const connect = async (on = store) => {
    await on.actions.notion.startConnect();
    const end = await on.actions.notion.finishConnect(returns.pop() as NotionReturn);
    await settled(on);
    return end;
  };
  const sync = async (on = store) => {
    await on.actions.notion.syncNow();
    await settled(on);
  };
  return { store, env, web, hooks, returns, open, connect, sync, later: (ms: number) => void (now += ms) };
}
