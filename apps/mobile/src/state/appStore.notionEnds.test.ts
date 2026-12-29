/** The Notion link when something ends it or crosses it: another sign-in, disconnecting, signing out, the background's time. */
import { describe, expect, it, vi } from "vitest";
import { READY_PATH, TOKEN_PATH, type NotionReturn } from "@studium-autopilot/notion";
import { DEMO_REFRESH_TEST_MS } from "./testing/connectorStore";
import { notionWorld, settled, stores } from "./testing/notionStore";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });

/** A request held until `release`, from the first one `matches` on. */
function held(hooks: Awaited<ReturnType<typeof notionWorld>>["hooks"], matches: (url: string) => boolean) {
  let release = () => undefined as void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  let reached = () => undefined as void;
  const arrived = new Promise<void>((resolve) => (reached = resolve));
  hooks.before = async (url, init) => {
    if (!matches(url)) return;
    reached();
    const { signal } = init;
    await Promise.race([
      gate,
      new Promise<never>((_, reject) => signal?.addEventListener("abort", () => reject(new Error("aborted")))),
    ]);
  };
  return { arrived, release: () => release() };
}
const api = (url: string) => url.startsWith("https://api.notion.com/");

describe("signing in to Notion", () => {
  it("keeps the sign-in under way when Notion's no answers an earlier one", async () => {
    const { store, web, returns } = await notionWorld("denied");
    await store.actions.notion.startConnect();
    const no = returns.pop() as NotionReturn;
    web.start = "up";
    await store.actions.notion.startConnect();
    expect(await store.actions.notion.finishConnect(no)).toEqual({ kind: "ignored" });
    expect(await store.actions.notion.finishConnect(returns.pop() as NotionReturn)).toEqual({ kind: "connected" });
    await settled(store);
  });

  it("throws an access away that comes after the student disconnected, and tells Notion so", async () => {
    const { store, env, web, hooks, returns } = await notionWorld();
    await store.actions.notion.startConnect();
    const { arrived, release } = held(hooks, (url) => url.endsWith(TOKEN_PATH));
    const end = store.actions.notion.finishConnect(returns.pop() as NotionReturn);
    await arrived;
    await store.actions.notion.disconnect();
    release();
    expect(await end).toEqual({ kind: "ignored" });
    expect(store.getSnapshot().notion.connected).toBe(false);
    expect(await env.secrets.get("notion.access")).toBeNull();
    expect(web.accessToken).toBe("revoked");
  });

  it("opens no browser for a student who disconnected while our server was asked", async () => {
    const { store, env, hooks, returns } = await notionWorld();
    const { arrived, release } = held(hooks, (url) => url.endsWith(READY_PATH));
    const start = store.actions.notion.startConnect();
    await arrived;
    await store.actions.notion.disconnect();
    release();
    expect(await start).toEqual({ kind: "ignored" });
    expect(returns).toEqual([]);
    expect(await env.secrets.get("notion.pending")).toBeNull();
  });

  it("starts anew in another workspace of the same name", async () => {
    const { store, web, connect } = await notionWorld("up", { all: false });
    await connect();
    web.notion.pages.clear();
    web.notion.sources.clear();
    web.workspaceId = "stand-in-2";
    await connect();
    expect(store.getSnapshot().notion.parts.files).toMatchObject({ on: true, deleted: false });
    expect(web.notion.rows("Unterlagen").length).toBeGreaterThan(5);
  });
});

describe("a sync that has to end", () => {
  it("lets go of Notion's pause at once when the student disconnects", async () => {
    const { store, web, connect } = await notionWorld("up", { all: false });
    await connect();
    web.notion.state = "limited";
    web.notion.pauseSeconds = 120;
    await store.actions.notion.syncNow();
    await vi.waitFor(() => expect(web.notion.state).toBe("up"));
    const before = Date.now();
    await store.actions.notion.disconnect();
    expect(Date.now() - before).toBeLessThan(20_000);
    expect(store.getSnapshot().notion.connected).toBe(false);
  });

  it("starts none on the way out or after it", async () => {
    const { store, web, hooks, connect } = await notionWorld();
    await connect();
    const { arrived } = held(hooks, api);
    await store.actions.study.addTodo({ text: "Noch schnell" });
    await store.actions.notion.syncNow();
    await arrived;
    const adding = store.actions.study.addTodo({ text: "Beim Schließen" });
    await stores.pop()?.close();
    expect(store.getSnapshot().notion.running).toBe(false);
    await adding.catch(() => undefined);
    const asked = web.requests.length;
    // Longer than a change waits for its sync.
    await new Promise((resolve) => setTimeout(resolve, 6000));
    expect(web.requests).toHaveLength(asked);
  });
});
