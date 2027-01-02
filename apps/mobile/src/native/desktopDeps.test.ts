import { createHash } from "node:crypto";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import { linkClientData } from "@studium-autopilot/connector/client";
import type { Clock } from "@studium-autopilot/core";
import type { Db } from "../data/db";
import { openNodeDb } from "../data/testing/nodeDb";
import type { AppStoreDeps } from "../services/runtime";
import { createTestEnvironment, type TestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "../state/appStore";
import { until } from "../state/testing/until";
import type { DesktopBridge, DesktopConnectorRequest } from "./desktopBridge";
import { createDesktopDeps, openDesktopDb } from "./desktopDeps";
import { openPlatform, sealPlatform, sha256Bytes } from "./sealing";
import { demoPageTexts } from "./testing/demoPageTexts";
import { webConnector } from "./webConnector";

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
    folder: { onChange: () => () => undefined },
    uni: { onAnswered: () => () => undefined },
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

/** The connector behind the bridge: the web harness's stand-in, which here names a proof of work as the server does, or refuses. */
function fakeConnector(refusal: { status: number; error: string } | null = null) {
  const asked: DesktopConnectorRequest[] = [];
  const server = webConnector(MONDAY, null, { seal: sealPlatform, open: openPlatform, sha256: sha256Bytes });
  const connector: DesktopBridge["connector"] = {
    send: async ({ path, ...request }) => {
      asked.push({ path, ...request });
      const answer = await server.http({ ...request, url: `${server.origin}${path}` });
      if (path !== "/v1/link/challenge" || answer === null) return answer;
      if (refusal) return { status: refusal.status, body: JSON.stringify({ error: refusal.error }), retryAfter: null };
      return { ...answer, body: JSON.stringify({ ...JSON.parse(answer.body), work: { bits: 6, parts: 2 } }) };
    },
  };
  return { connector, asked, routes: () => asked.map(({ method, path }) => `${method} ${path}`) };
}

async function withConnector(refusal?: { status: number; error: string }) {
  const env = createTestEnvironment();
  const base = webDeps(env);
  const server = fakeConnector(refusal);
  const bridge = { ...fakeBridge(env).bridge, connector: server.connector };
  const { connector, openSearchDb, pageTexts } = createDesktopDeps(base, bridge);
  const deps = { ...base, openSearchDb, ...(pageTexts ? { pageTexts } : {}), ...(connector ? { connector } : {}) };
  return { store: await started(deps, true), server };
}

const leadingZeroBits = (bytes: Buffer) => Math.clz32(bytes.readUInt32BE(0));

it("links an assistant through a proof of work, sends the PDFs' text, and nothing before the consent or after the deletion", async () => {
  const { store, server } = await withConnector();
  const { connector } = store.actions;
  expect(store.getSnapshot().connector.available).toBe(true);
  expect(await modulesWithWord(store)).toContain("S100");
  expect(server.asked).toEqual([]);

  expect(await connector.connectAssistant()).toMatchObject({ kind: "code" });
  expect(server.routes().slice(0, 3)).toEqual(["POST /v1/link/challenge", "POST /v1/link", "PUT /v1/snapshot"]);
  const sent = JSON.parse(server.asked[1]?.body as string) as {
    upload_secret: string;
    attestation: { kind: string; challenge: string; work: number[] };
  };
  const { kind, challenge, work } = sent.attestation;
  expect([kind, work.length]).toEqual(["open", 2]);
  const sha = (...parts: (string | Buffer)[]) =>
    createHash("sha256")
      .update(Buffer.concat(parts.map((p) => Buffer.from(p as string))))
      .digest();
  const seed = sha(`studium-autopilot open work v1\n${linkClientData(challenge, sent.upload_secret)}`);
  work.forEach((nonce, part) => {
    const tail = Buffer.alloc(5);
    tail.writeUInt8(part);
    tail.writeUInt32BE(nonce, 1);
    expect(leadingZeroBits(sha(seed, tail))).toBeGreaterThanOrEqual(6);
  });
  await until(() => expect(store.getSnapshot().connector.text?.documents).toBeGreaterThan(0));

  expect(await connector.disconnectAll()).toBe("deleted");
  expect(server.routes().at(-1)).toBe("DELETE /v1/link");
  const atDeletion = server.asked.length;
  await store.actions.account.refresh();
  await store.background();
  expect(server.asked).toHaveLength(atDeletion);
});

it("names why the server took no link, and keeps none", async () => {
  for (const [status, error, reason] of [
    [403, "open_off", "gate-off"],
    [503, "open_links_today", "open-today"],
    [503, "connector_full", "full"],
  ] as const) {
    const { store, server } = await withConnector({ status, error });
    expect(await store.actions.connector.connectAssistant()).toMatchObject({ kind: "failed", reason });
    expect(store.getSnapshot().connector.linked).toBe(false);
    expect(server.routes()).toEqual(["POST /v1/link/challenge"]);
  }
});
