/**
 * Test support, imported only by tests: the store with the demo signed in and refreshed, against the stand-in WebDAV server
 * (`native/webMirror.ts`), for the mirror's flow tests (docs/mirror.md).
 */
import type { Clock } from "@studium-autopilot/core";
import { createWebMirror, WEB_MIRROR_LOGIN, type WebMirrorServer, type WebMirrorStart } from "../../native/webMirror";
import type { TestEnvironment } from "../../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "../appStore";
import type { AppStore } from "../store";
import { cloneSeededDemoEnv } from "./connectorStore";

/** Wednesday 11 November 2026, 12:00 in Berlin. */
export const NOON = Date.UTC(2026, 10, 11, 11, 0);

export const LOGIN = WEB_MIRROR_LOGIN;

const stores: AppStoreHandle[] = [];

/** For each test file's `afterEach`. */
export async function closeStores(): Promise<void> {
  while (stores.length) await stores.pop()?.close();
}

/** Resolves once no push runs. */
export function pushed(store: AppStore): Promise<void> {
  return new Promise((resolve) => {
    const check = () => {
      if (store.getSnapshot().mirror.pushing) return;
      stop();
      resolve();
    };
    const stop = store.subscribe(check);
    check();
  });
}

export interface MirrorWorld {
  store: AppStoreHandle;
  env: TestEnvironment;
  server: WebMirrorServer;
  advance(ms: number): void;
}

/** The demo signed in and refreshed once, the mirror not set up yet. */
export async function demoWithServer(
  start: WebMirrorStart = "up",
  options: { env?: TestEnvironment; server?: WebMirrorServer } = {},
): Promise<MirrorWorld> {
  let now = NOON;
  const clock: Clock = { now: () => now };
  const env = options.env ?? (await cloneSeededDemoEnv());
  const server = options.server ?? createWebMirror(start);
  const store = createAppStore({ ...env.deps(clock), mirror: { fetch: server.fetch, standIn: true } });
  stores.push(store);
  await store.ready;
  if (!store.getSnapshot().onboarded) {
    await store.actions.account.saveUniLogin("demo", "x");
    await store.actions.account.refresh();
  }
  await pushed(store);
  return { store, env, server, advance: (ms) => void (now += ms) };
}

/** The blobs and the manifest the stand-in holds. */
export function onServer(server: WebMirrorServer): {
  blobs: string[];
  manifest: {
    writer: string;
    pending: number;
    files: { path: string; sha256: string; edited: boolean; module: string | null }[];
  } | null;
} {
  const prefix = "studium-autopilot/blobs/";
  const blobs = [...server.files.keys()]
    .filter((path) => path.startsWith(prefix))
    .map((path) => path.slice(prefix.length))
    .sort();
  const text = server.files.get("studium-autopilot/manifest.json");
  return { blobs, manifest: text ? JSON.parse(new TextDecoder().decode(text)) : null };
}
