import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import type { Db } from "../data/db";
import { openNodeDb } from "../data/testing/nodeDb";
import type { AppStoreDeps } from "../services/runtime";
import { createTestEnvironment, type TestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "../state/appStore";
import { until } from "../state/testing/until";
import type { DesktopBridge } from "./desktopBridge";
import { createDesktopDeps, openDesktopDb } from "./desktopDeps";
import { demoPageTexts } from "./testing/demoPageTexts";

const MONDAY: Clock = { now: () => Date.UTC(2026, 10, 9, 9, 0) };

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

/** The main process's side: the search index's file and the demo PDFs' text, with every PDF read noted. */
function fakeBridge(env: TestEnvironment) {
  const read: string[] = [];
  const texts = demoPageTexts(env.deps(MONDAY).files.uri);
  let db: Db | null = null;
  const opened = () => db ?? expect.fail("not open");
  const bridge = {
    db: {
      open: async () => ((db = openNodeDb(join(env.root, "search.db"))), 1),
      exec: (_handle, sql) => opened().exec(sql),
      run: (_handle, sql, params) => opened().run(sql, params),
      all: (_handle, sql, params) => opened().all(sql, params),
      get: (_handle, sql, params) => opened().get(sql, params),
      close: () => opened().close(),
    } satisfies DesktopBridge["db"],
    files: {
      pageTexts: async (path: string) => {
        read.push(path);
        const pages = await texts(path);
        return pages === "unavailable" ? null : [...pages];
      },
    },
    uni: { onAnswered: () => () => undefined },
    background: { started: false, onShown: () => () => undefined },
    network: { dataUse: async () => "free" },
  } as unknown as DesktopBridge;
  return { bridge, read };
}

/** The web export's deps, which have no PDF reader of their own. */
function webDeps(env: TestEnvironment): AppStoreDeps {
  const { pageTexts: _none, ...web } = env.deps(MONDAY);
  return web;
}

async function started(deps: AppStoreDeps, signIn: boolean): Promise<AppStoreHandle> {
  const store = createAppStore({ ...deps, autoRefresh: false });
  stores.push(store);
  await store.ready;
  if (signIn) await store.actions.account.saveUniLogin("demo", "egal");
  await store.actions.account.refresh();
  return store;
}

/** The modules of the documents with a word of S100's slides, which no title has, once every PDF went through the index. */
const modulesWithWord = (store: AppStoreHandle) =>
  until(async () => {
    const result = await store.actions.documents.searchDocuments("gewinnfunktion");
    if (result.kind !== "ok") return expect.fail(result.kind);
    expect(result.unindexed).toBe(0);
    return result.hits.map((hit) => hit.file.moduleCode);
  });

it("finds a word inside a PDF, and reads an older index's PDFs again once", async () => {
  const env = createTestEnvironment();
  const { bridge, read } = fakeBridge(env);
  const base = webDeps(env);
  const desktop = createDesktopDeps(base, bridge);
  const { openSearchDb, pageTexts = async () => "unavailable" } = desktop;

  // The version before: no PDF reader, every PDF kept as one without text.
  const openBefore = () => openDesktopDb(bridge.db, "search");
  const before = await started({ ...base, openSearchDb: openBefore }, true);
  expect(await modulesWithWord(before)).toEqual([]);
  await stores.pop()?.close();

  const updated = await started({ ...base, openSearchDb, pageTexts }, false);
  expect(await modulesWithWord(updated)).toContain("S100");
  expect(new Set(read).size).toBe(read.length);
  await stores.pop()?.close();

  const reads = read.length;
  const again = await started({ ...base, openSearchDb, pageTexts }, false);
  expect(await modulesWithWord(again)).toContain("S100");
  expect(read).toHaveLength(reads);
});

it("asks Windows what the network costs before a refresh loads files", async () => {
  const filesAfterRefresh = async (use: "free" | "saving") => {
    const env = createTestEnvironment();
    const network = { dataUse: () => new Promise((answer) => setTimeout(() => answer(use), 1000)) };
    const bridge = { ...fakeBridge(env).bridge, network } as unknown as DesktopBridge;
    const base = webDeps(env);
    const { dataUse, askDataUse } = createDesktopDeps(base, bridge);
    const store = await started({ ...base, ...(dataUse && askDataUse ? { dataUse, askDataUse } : {}) }, true);
    const { refresh } = store.getSnapshot().connections;
    return refresh.running ? expect.fail("still refreshing") : refresh.downloaded;
  };
  expect(await filesAfterRefresh("free")).toBeGreaterThan(0);
  expect(await filesAfterRefresh("saving")).toBe(0);
});

it("names the changed pages of a new version", async () => {
  const env = createTestEnvironment();
  const base = webDeps(env);
  const { openSearchDb, pageTexts } = createDesktopDeps(base, fakeBridge(env).bridge);
  const store = await started({ ...base, openSearchDb, ...(pageTexts ? { pageTexts } : {}) }, true);
  const versions = store.getSnapshot().documents.newFiles.flatMap((file) => file.newVersion ?? []);
  expect(versions).toEqual([{ changedPages: [[2, 3]] }]);
});

it("sends \"Fehlt etwas?\" with the app's version, to no address but the receiver's, and nothing at the start", async () => {
  const env = createTestEnvironment();
  const sent: string[] = [];
  let status: number | null = 201;
  const bridge = {
    ...fakeBridge(env).bridge,
    appVersion: "1.0.11",
    suggestions: { send: async (json: string) => (sent.push(json), status) },
  } as unknown as DesktopBridge;
  const base = webDeps(env);
  const { postJson, appVersion } = createDesktopDeps(base, bridge);
  const store = createAppStore({ ...base, ...(postJson ? { postJson } : {}), appVersion, autoRefresh: false });
  stores.push(store);
  await store.ready;
  await store.actions.account.refresh();
  expect(sent).toEqual([]);
  const wish = { kind: "feature", text: "Dunkler Modus für Karten" } as const;
  expect(await store.actions.study.sendSuggestion(wish)).toEqual({ kind: "sent" });
  expect(sent.map((json) => JSON.parse(json))).toEqual([{ art: "funktion", text: wish.text, app: "1.0.11" }]);
  status = null;
  expect(await store.actions.study.sendSuggestion(wish)).toEqual({ kind: "offline" });
  await expect(postJson?.("https://other.example/v1/wunsch", "{}")).rejects.toThrow("receiver only");
  expect(sent).toHaveLength(2);
});

it("keeps what an earlier version saved unsent until the student names it again", () => {
  const env = createTestEnvironment();
  expect(createDesktopDeps(webDeps(env), fakeBridge(env).bridge).olderRequestsStay).toBe(true);
});

it("counts as in the background until the student opens the app Windows started to refresh", () => {
  const env = createTestEnvironment();
  let open = () => {};
  const background = { started: true, onShown: (listener: () => void) => ((open = listener), () => undefined) };
  const bridge = { ...fakeBridge(env).bridge, background } as unknown as DesktopBridge;
  const { inForeground } = createDesktopDeps(webDeps(env), bridge);
  expect(inForeground()).toBe(false);
  open();
  expect(inForeground()).toBe(true);
});
