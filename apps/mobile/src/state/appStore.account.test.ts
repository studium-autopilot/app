import { readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import { createDemoTransport } from "@studium-autopilot/demo";
import type { Transport } from "@studium-autopilot/uni";
import type { NotionReturn } from "@studium-autopilot/notion";
import type { AppFileSystem } from "../native/files";
import { createWebNotion } from "../native/webNotion";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";
import { DEMO_REFRESH_TEST_MS } from "./testing/connectorStore";
import { settled } from "./testing/notionStore";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS });

const MONDAY: Clock = { now: () => Date.UTC(2026, 10, 9, 9, 0) };

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

/** The fake university, taking any `zx…` account as its one student: a real (not demo) login with documents and dates. */
function anyAccount(files: AppFileSystem): Transport {
  const university = createDemoTransport({
    clock: MONDAY,
    writeFile: (destination, bytes) => files.writeBytes(destination, bytes),
  });
  const alias = (body: string | null) => body?.replace(/\b(j_username|asdf)=zx[a-z0-9]+/g, "$1=demo") ?? null;
  return {
    text: (request) => university.text({ ...request, body: alias(request.body) }),
    download: (request) => university.download({ ...request, body: alias(request.body) }),
    clearCookies: (hosts) => university.clearCookies(hosts),
  };
}

function filesUnder(dir: string): string[] {
  try {
    return readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && !entry.name.startsWith("."))
      .map((entry) => entry.name);
  } catch {
    return [];
  }
}

describe("another university account on the same device", () => {
  it("forgets the account before's documents, dates and sending address when another signs in, and all of it on signing out", async () => {
    const env = createTestEnvironment();
    const deps = env.deps(MONDAY);
    const store = createAppStore({ ...deps, transport: anyAccount(deps.files), autoRefresh: false });
    stores.push(store);
    await store.ready;
    expect(await store.actions.account.saveUniLogin("zxabc01", "pw")).toBe("verified");
    await store.actions.account.refresh();
    const documents = join(env.root, "Documents");
    expect(filesUnder(documents).length).toBeGreaterThan(5);
    await store.actions.mail.setMailFrom("anna@student.uni-tuebingen.de");
    const read = () => store.getSnapshot().connections.refresh.feedsReadAt;
    expect(read()).toEqual({ ilias: MONDAY.now(), alma: MONDAY.now() });
    // The central data are offline in tests: the refresh ends with a problem, which the account's sign-out clears.
    expect(store.getSnapshot().connections.refresh.problem).not.toBeNull();

    expect(await store.actions.account.saveUniLogin("zxabc02", "pw")).toBe("verified");
    expect(filesUnder(documents)).toEqual([]);
    expect(read()).toEqual({ ilias: null, alma: null });
    expect(await env.secrets.get("mail.from")).toBeNull();
    expect(await store.actions.mail.mailFrom()).toBeNull();
    expect(store.getSnapshot().connections.uniLogin).toMatchObject({ userName: "zxabc02" });

    await store.actions.account.refresh();
    expect(filesUnder(documents).length).toBeGreaterThan(5);
    await store.actions.account.removeUniLogin();
    expect(filesUnder(documents)).toEqual([]);
    expect(store.getSnapshot().connections.refresh).toMatchObject({ lastSuccessAt: null, problem: null, closed: null });
    expect(store.getSnapshot().connections.uniLogin).toMatchObject({ userName: null });
  });

  it("ends the link to Notion with the account, and goes on with the same rows once the student connects again", async () => {
    const env = createTestEnvironment();
    const deps = env.deps(MONDAY);
    const returns: NotionReturn[] = [];
    const web = createWebNotion("up", (back) => void returns.push(back));
    const store = createAppStore({
      ...deps,
      transport: anyAccount(deps.files),
      notion: web.deps,
      autoRefresh: false,
    });
    stores.push(store);
    await store.ready;
    const { account, notion, study } = store.actions;
    const connect = async () => {
      await notion.setNotionPart("tasks", true);
      await notion.startConnect();
      expect(await notion.finishConnect(returns.pop() as NotionReturn)).toEqual({ kind: "connected" });
      await settled(store);
    };
    const ended = async () => {
      expect(store.getSnapshot().notion).toMatchObject({ connected: false, files: { sent: 0, linked: 0 } });
      expect(await env.secrets.get("notion.access")).toBeNull();
      expect(web.accessToken).toBe("revoked");
    };
    const ticked = () => web.notion.row("Aufgaben", "Buch leihen").properties.Erledigt?.checkbox;

    await account.saveUniLogin("zxabc01", "pw");
    await study.addTodo({ text: "Buch leihen" });
    await connect();
    const id = store.getSnapshot().todos[0]?.id ?? "";
    await study.setTodoDone(id, true);
    await notion.syncNow();
    await settled(store);
    expect(ticked()).toBe(true);

    expect(await account.saveUniLogin("zxabc02", "pw")).toBe("verified");
    await ended();
    const asked = web.requests.length;
    await account.refresh();
    await settled(store);
    expect(web.requests).toHaveLength(asked);

    await study.setTodoDone(id, false);
    await connect();
    expect(store.getSnapshot().todos).toMatchObject([{ text: "Buch leihen", done: false }]);
    expect(ticked()).toBe(false);
    expect(web.notion.rows("Aufgaben")).toHaveLength(1);

    await account.removeUniLogin();
    await ended();
  });
});
