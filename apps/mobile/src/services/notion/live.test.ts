/**
 * The same sync against the real Notion (docs/notion.md › Checking the sync): the demo's semester goes into the workspace of the
 * token in the file `NOTION_TOKEN_FILE` names, and what this run made into its trash at the end. Without that variable it
 * doesn't run, and in a workspace that already has the app's databases it stops before it writes anything.
 */
import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { NOTION_VERSION, TOKEN_PATH, type NotionReturn } from "@studium-autopilot/notion";
import type { NotionFetch } from "../../native/notionHttp";
import { createAppStore } from "../../state/appStore";
import { cloneSeededDemoEnv, NOON } from "../../state/testing/connectorStore";
import { NOTION_WORDS } from "./words";

const tokenFile = process.env.NOTION_TOKEN_FILE;
const API = "https://api.notion.com/v1/";
const LONG = 15 * 60_000;
/** The demo's day, going on at the clock's pace. */
const started = Date.now();
const clock = { now: () => NOON + Date.now() - started };

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Our server's part of the sign-in, answered here with the token; everything else goes to Notion. */
function live(accessToken: string) {
  const writes: string[] = [];
  const made: string[] = [];
  const headers = {
    authorization: `Bearer ${accessToken}`,
    "notion-version": NOTION_VERSION,
    "content-type": "application/json",
  };
  const ask = async (method: string, path: string, body: unknown) => {
    let response = await fetch(`${API}${path}`, { method, headers, body: JSON.stringify(body) });
    while (response.status === 429) {
      await pause(Number(response.headers.get("retry-after") ?? 5) * 1000);
      response = await fetch(`${API}${path}`, { method, headers, body: JSON.stringify(body) });
    }
    if (!response.ok) throw new Error(`${method} ${path}: ${response.status}`);
    return (await response.json()) as Record<string, unknown>;
  };
  const send: NotionFetch = async (url, init) => {
    if (!url.startsWith(API)) {
      const body = url.endsWith(TOKEN_PATH) ? { accessToken, refreshToken: null, workspace: "Live" } : null;
      return { status: body ? 200 : 204, url, headers: { get: () => null }, text: async () => JSON.stringify(body) };
    }
    if (init.method === "PATCH" || /\/(?:pages|databases|views|file_uploads)$/.test(url))
      writes.push(`${init.method} ${url}`);
    const response = await fetch(url, init);
    if (init.method !== "POST" || !url.endsWith("/databases")) return response;
    const text = await response.text();
    if (response.ok) made.push((JSON.parse(text) as { id: string }).id);
    return { status: response.status, url: response.url, headers: response.headers, text: async () => text };
  };
  return {
    writes,
    made,
    send,
    async empty(): Promise<boolean> {
      const keys = Object.values(NOTION_WORDS.notes).map((notes) => notes.key ?? "");
      const body = { filter: { property: "object", value: "data_source" }, page_size: 100 };
      for (let from = {}; ;) {
        const answer = await ask("POST", "search", { ...body, ...from });
        const found = JSON.stringify(answer);
        if (keys.some((key) => found.includes(key))) return false;
        if (answer.has_more !== true) return true;
        from = { start_cursor: answer.next_cursor };
      }
    },
    async clear(): Promise<void> {
      for (const id of made) await ask("PATCH", `databases/${id}`, { in_trash: true });
    },
  };
}

async function device(name: string, notion: ReturnType<typeof live>) {
  const returns: NotionReturn[] = [];
  const env = await cloneSeededDemoEnv();
  const store = createAppStore({
    ...env.deps(clock),
    // Notion's rate limit is waited out, unlike the tests' own pauses.
    sleep: pause,
    notion: {
      origin: "https://mcp.studium-autopilot.de",
      fetch: notion.send,
      standIn: true,
      open: async (url) =>
        void returns.push({
          kind: "ticket",
          ticket: "live-ticket-".repeat(5),
          challenge: new URL(url).searchParams.get("c") ?? "",
        }),
    },
  });
  await store.ready;
  for (const part of ["entries", "tasks"] as const) await store.actions.notion.setNotionPart(part, true);
  /** How many writes a sync took. */
  const sync = async (start: () => Promise<unknown>): Promise<number> => {
    const [before, at] = [notion.writes.length, Date.now()];
    await start();
    await vi.waitFor(() => expect(store.getSnapshot().notion.running).toBe(false), { timeout: LONG, interval: 200 });
    const { problem, files, syncedAt } = store.getSnapshot().notion;
    const count = notion.writes.length - before;
    console.log(`${name}: ${Date.now() - at} ms, ${count} writes, ${files.sent} files, problem: ${problem}`);
    expect({ problem, errors: env.errors, done: syncedAt !== null }).toEqual({ problem: null, errors: [], done: true });
    return count;
  };
  await store.actions.notion.startConnect();
  return {
    store,
    connect: () => sync(() => store.actions.notion.finishConnect(returns.pop() as NotionReturn)),
    again: () => sync(() => store.actions.notion.syncNow()),
  };
}

it.skipIf(!tokenFile)(
  "fills the databases, writes nothing twice, and another device finds them",
  async () => {
    const notion = live(readFileSync(tokenFile as string, "utf8").trim());
    expect(await notion.empty(), "this workspace already has the app's databases").toBe(true);
    try {
      const phone = await device("first device", notion);
      expect(await phone.connect()).toBeGreaterThan(200);
      expect(notion.made).toHaveLength(3);
      expect(phone.store.getSnapshot().notion.files.sent).toBeGreaterThan(20);
      expect(await phone.again()).toBe(0);
      const tablet = await device("second device", notion);
      await tablet.connect();
      expect(notion.made).toHaveLength(3);
      await Promise.all([phone.store.close(), tablet.store.close()]);
    } finally {
      await notion.clear();
    }
  },
  LONG,
);
