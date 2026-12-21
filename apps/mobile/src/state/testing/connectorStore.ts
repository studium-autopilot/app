/**
 * The store against the web's stand-in connector (`native/webConnector.ts`), for the connector's flow tests: every request
 * recorded, a switch that takes it offline, one for a link the server no longer has, one that makes sealing throw on this
 * device (expo-crypto's native AES failing), and one for a link with its own places. Sealing and opening are Node's WebCrypto, as the server's.
 */
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, vi } from "vitest";
import { webPlatform, type WebGlobals } from "@studium-autopilot/connector";
import type { AppHttp, AppHttpRequest, SealPlatform } from "@studium-autopilot/connector/client";
import type { Clock } from "@studium-autopilot/core";
import type { SecretStore } from "../../native/credentials";
import { webConnector, type WebConnectorStart } from "../../native/webConnector";
import type { ConnectorDeps } from "../../services/connector/deps";
import { createTestEnvironment, type TestEnvironment } from "../../services/testing/nodeDeps";
import { openNodeDb } from "../../data/testing/nodeDb";
import { createAppStore, type AppStoreDeps, type AppStoreHandle } from "../appStore";

export const NOON = Date.UTC(2026, 10, 11, 11, 0);
export const MINUTE = 60_000;

/**
 * How long a test waits for the demo's first refresh: a guard against a stuck refresh, not a slow one. Most tests clone a
 * pre-seeded refreshed demo database once per worker (`linked()`), so the 48-document refresh runs at most once per worker.
 */
export const FIRST_REFRESH_MS = 60_000;
/**
 * The test and hook timeout of a file whose tests wait for that refresh: `vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS,
 * hookTimeout: DEMO_REFRESH_TEST_MS })` at its top, after the imports.
 */
export const DEMO_REFRESH_TEST_MS = FIRST_REFRESH_MS + 30_000;
export const platform = webPlatform(globalThis as unknown as WebGlobals);
const sealing = {
  seal: platform,
  open: platform,
  sha256: async (bytes: Uint8Array) => new Uint8Array(createHash("sha256").update(bytes).digest()),
};

export function connector(clock: Clock, start: WebConnectorStart = null) {
  // `places`: the link's places for connections in every listing, as on a link with its own cap (docs/connector.md › Pairing).
  const net = { offline: false, gone: false, sealThrows: false, places: null as number | null };
  const seal: SealPlatform = {
    gzip: (bytes) => platform.gzip(bytes),
    utf8Encode: (text) => platform.utf8Encode(text),
    crypto: {
      randomBytes: (n) => platform.crypto.randomBytes(n),
      aesGcmEncrypt: (...args) =>
        net.sealThrows ? Promise.reject(new Error("AES-GCM failed")) : platform.crypto.aesGcmEncrypt(...args),
    },
  };
  const deps = webConnector(clock, start, { ...sealing, seal });
  const requests: AppHttpRequest[] = [];
  const http: AppHttp = async (request) => {
    if (net.offline) return null;
    requests.push(request);
    if (
      net.gone &&
      request.url.includes("/v1/") &&
      !request.url.endsWith("/v1/link/challenge") &&
      request.method !== "POST"
    )
      return { status: 404, body: '{"error":"not_found"}', retryAfter: null };
    const answer = await deps.http(request);
    if (net.places === null || answer === null || !answer.body.includes('"connections"')) return answer;
    return { ...answer, body: JSON.stringify({ ...(JSON.parse(answer.body) as object), max_connections: net.places }) };
  };
  const routes = () => requests.map((request) => `${request.method} ${request.url.slice(deps.origin.length)}`);
  return { deps: { ...deps, http } satisfies ConnectorDeps, requests, routes, net };
}

const stores: AppStoreHandle[] = [];

/** For each test file's `afterEach`. */
export async function closeStores(): Promise<void> {
  while (stores.length) await stores.pop()?.close();
}

/** A store closed in the test (a restart): `closeStores` leaves it. */
export async function closeStore(store: AppStoreHandle): Promise<void> {
  await store.close();
  stores.splice(stores.indexOf(store), 1);
}

/** `deps`: what a test sets in place of the environment's (its own `sleep`, `inForeground`). */
export async function open(
  options: {
    env?: TestEnvironment;
    start?: WebConnectorStart;
    server?: ReturnType<typeof connector>;
    deps?: Partial<AppStoreDeps>;
  } = {},
) {
  let now = NOON;
  const clock: Clock = { now: () => now };
  const env = options.env ?? createTestEnvironment();
  const server = options.server ?? connector(clock, options.start ?? null);
  const store = createAppStore({ ...env.deps(clock), connector: server.deps, ...options.deps });
  stores.push(store);
  await store.ready;
  return { store, env, server, advance: (ms: number) => void (now += ms), clock };
}

interface SeededDemo {
  root: string;
  secrets: readonly (readonly [string, string])[];
}

let seededDemoPromise: Promise<SeededDemo> | null = null;

const sleepMs = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Runs one full demo sign-in + first refresh per Vitest run (shared across worker processes) and caches its DB, files, and secrets. */
function seededDemo(): Promise<SeededDemo> {
  if (seededDemoPromise) return seededDemoPromise;
  seededDemoPromise = (async () => {
    const sharedDir = process.env.SA_DEMO_SEED_DIR;
    if (sharedDir) {
      const readyFile = join(sharedDir, ".ready.json");
      const dataDir = join(sharedDir, "data");
      const lockDir = `${sharedDir}.lock`;
      const deadline = Date.now() + FIRST_REFRESH_MS;
      for (;;) {
        if (existsSync(readyFile)) {
          const secrets = JSON.parse(readFileSync(readyFile, "utf8")) as [string, string][];
          return { root: dataDir, secrets };
        }
        if (Date.now() > deadline) throw new Error(`Timed out waiting for shared demo seed in ${sharedDir}`);
        try {
          mkdirSync(lockDir);
        } catch {
          await sleepMs(100);
          continue;
        }
        try {
          if (!existsSync(readyFile)) {
            const built = await buildSeededDemo();
            mkdirSync(sharedDir, { recursive: true });
            cpSync(built.root, dataDir, { recursive: true });
            rmSync(built.root, { recursive: true, force: true });
            writeFileSync(readyFile, JSON.stringify(built.secrets), "utf8");
          }
        } finally {
          try {
            rmSync(lockDir, { recursive: true, force: true });
          } catch {
            // Ignore lock cleanup race.
          }
        }
        const secrets = JSON.parse(readFileSync(readyFile, "utf8")) as [string, string][];
        return { root: dataDir, secrets };
      }
    }
    const built = await buildSeededDemo();
    process.once("exit", () => {
      try {
        rmSync(built.root, { recursive: true, force: true });
      } catch {
        // Best-effort temp cleanup at worker exit.
      }
    });
    return built;
  })();
  return seededDemoPromise;
}

async function buildSeededDemo(): Promise<SeededDemo> {
  const entries = new Map<string, string>();
  const secrets: SecretStore = {
    get: async (key) => entries.get(key) ?? null,
    set: async (key, value) => void entries.set(key, value),
    delete: async (key) => void entries.delete(key),
  };
  const env = createTestEnvironment({ persist: true, secrets });
  const clock: Clock = { now: () => NOON };
  const store = createAppStore({ ...env.deps(clock), connector: connector(clock).deps });
  await store.ready;
  try {
    await store.actions.account.saveUniLogin("demo", "x");
    await vi.waitFor(
      () => {
        const { refresh, refreshRuns } = store.getSnapshot().connections;
        const why = JSON.stringify({
          outcome: refresh.outcome,
          problem: refresh.problem,
          last: refreshRuns[0] ?? null,
        });
        expect(refresh, why).toMatchObject({ running: false, lastSuccessAt: NOON });
      },
      { timeout: FIRST_REFRESH_MS },
    );
  } finally {
    await store.close();
  }
  return { root: env.root, secrets: [...entries.entries()] };
}

/** Clones the worker-shared pre-seeded demo DB, downloaded files, and secrets into an isolated `TestEnvironment`. */
export async function cloneSeededDemoEnv(): Promise<TestEnvironment> {
  const template = await seededDemo();
  const cloned = createTestEnvironment();
  cpSync(template.root, cloned.root, { recursive: true });
  for (const [key, value] of template.secrets) await cloned.secrets.set(key, value);
  return cloned;
}

/** Demo signed in, its first refresh done (else the refresh lands in a later upload), and linked; the first upload done. */
export async function linked(start: WebConnectorStart = null, env?: TestEnvironment, deps?: Partial<AppStoreDeps>) {
  let opened: Awaited<ReturnType<typeof open>>;
  if (env === undefined && deps === undefined) {
    opened = await open({ start, env: await cloneSeededDemoEnv() });
  } else {
    opened = await open({ start, ...(env ? { env } : {}), ...(deps ? { deps } : {}) });
    await opened.store.actions.account.saveUniLogin("demo", "x");
    await vi.waitFor(
      () => {
        const { refresh, refreshRuns } = opened.store.getSnapshot().connections;
        // How a refresh that ended without success ended: the diff alone hides it.
        const why = JSON.stringify({
          outcome: refresh.outcome,
          problem: refresh.problem,
          last: refreshRuns[0] ?? null,
        });
        expect(refresh, why).toMatchObject({ running: false, lastSuccessAt: NOON });
      },
      { timeout: FIRST_REFRESH_MS },
    );
  }
  const outcome = await opened.store.actions.connector.connectAssistant();
  if (outcome.kind !== "code") throw new Error(`no code: ${JSON.stringify(outcome)}`);
  return { ...opened, outcome };
}

/**
 * `opened` closed and opened again as a link agreed to under consent `version` (its stored `consentVersion` set so): below 4 a
 * sent deck waits for Übernehmen instead of coming in on its own (`services/connector/deckArrivals.ts`).
 */
export async function atConsent(opened: Awaited<ReturnType<typeof linked>>, version: number) {
  await closeStore(opened.store);
  const db = openNodeDb(opened.env.dbPath);
  const row = await db.get<{ value: string }>("SELECT value FROM device_value WHERE key = 'connector'");
  const values = JSON.parse(row?.value ?? "{}") as Record<string, unknown>;
  await db.run("UPDATE device_value SET value = ? WHERE key = 'connector'", [
    JSON.stringify({ ...values, consentVersion: version }),
  ]);
  await db.close();
  const again = await open({ env: opened.env, server: opened.server });
  return { ...again, outcome: opened.outcome };
}
