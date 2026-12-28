/**
 * The HTTP-level fake of the relay, for the devices' tests (the app's relay backend, the Windows main process): `fetch` takes what a device
 * sends and answers what the Worker would, because behind it runs the server itself (`createRelay`) on sql.js and a memory
 * bucket, with a clock the test moves. The contract test (`contract.ts`) holds it and the Worker in Miniflare to the same
 * answers, and every behaviour suite (`../suites`) runs on both. Its invite gate is on, and `open` with light work
 * (`TEST_OPEN`); App Attest is off unless a test passes a gate of its own, or `attest` for the stand-in that takes what
 * `fakeAttest` makes (`attest.ts`).
 */
import { webPlatform, type WebGlobals } from "@studium-autopilot/connector";
import { fakeAppAttestGate } from "./attest";
import {
  createRelay,
  inviteGate,
  openGate,
  type Relay,
  type RelayDb,
  type RelayDeps,
  type RelayRequest,
  type RelayResponse,
  type SpaceGate,
} from "../../server";
import { SYNC_PREFIX } from "../../protocol";
import { DEFAULT_BUDGET, worldBucket, type RelayIsolate, type World, type WorldOptions } from "../suites/world";
import { LIVE_ROUTE } from "../../live";
import { fakeLive, type FakeLive, type FakeLiveEnd } from "./fakeLive";
import { memoryBucket, type MemoryBucket } from "./memoryBucket";
import { sqlDb } from "./sqlDb";

export const FAKE_ORIGIN = "https://relay.test";
/** The fake's invite: a test value, never a secret. */
export const FAKE_INVITE = "dGVzdC1yZWxheS1pbnZpdGUtbm90LWEtc2VjcmV0LTA";
/** The work of the fakes' `open` gate: a few hundred hashes, so a test's devices create through it at once. */
export const TEST_OPEN = { bits: 6, parts: 2 } as const;
/** Monday 16 November 2026, 14:02 in Berlin. */
export const FAKE_START = Date.UTC(2026, 10, 16, 13, 2);

const platform = webPlatform(globalThis as unknown as WebGlobals);

export interface FakeRelay extends World {
  fetch(input: string | URL | Request, init?: RequestInit): Promise<Response>;
  now(): number;
  db: RelayDb;
  bucket: MemoryBucket;
  logs: Record<string, unknown>[];
  live: FakeLive;
  /** Opens the live channel as a device does; its end of the socket, or the status that refused it. */
  connectLive(authorization: string): Promise<{ status: number; end: FakeLiveEnd | null }>;
}

/** A `Request` as the relay reads it: a file PUT's body as its stream, unread; any other body as text. */
export async function relayRequestOf(request: Request): Promise<RelayRequest> {
  const path = new URL(request.url).pathname;
  const streamed = request.method === "PUT" && path.startsWith(`${SYNC_PREFIX}files/`);
  return {
    method: request.method,
    path,
    header: (name) => request.headers.get(name),
    text: streamed || request.method === "GET" ? "" : await request.text(),
    body: streamed ? request.body : null,
  };
}

export function responseOf(answer: RelayResponse): Response {
  const body =
    answer.body === null
      ? null
      : typeof answer.body === "string"
        ? answer.body
        : (answer.body.stream as ConstructorParameters<typeof Response>[0]);
  return new Response(body, { status: answer.status, headers: answer.headers });
}

/** `relay` as an isolate a test drives, its `waitUntil` work kept in `pending`. */
export function isolateOver(relay: Relay, pending: Promise<unknown>[]): RelayIsolate {
  return {
    fetch: async (input, init) =>
      responseOf(
        await relay.fetch(await relayRequestOf(new Request(input, init)), {
          waitUntil: (promise) => void pending.push(promise),
        }),
      ),
    flush: async () => void (await relay.flush()),
  };
}

export async function fakeRelay(
  options: WorldOptions & { noLive?: boolean; start?: number; gates?: SpaceGate[]; attest?: boolean } = {},
): Promise<FakeRelay> {
  let now = options.start ?? FAKE_START;
  const clock = { now: () => now };
  const db = await sqlDb();
  const bucket = memoryBucket(clock);
  const logs: Record<string, unknown>[] = [];
  const pending: Promise<unknown>[] = [];
  const alerts: World["alerts"] = [];
  const live = fakeLive();
  const deps: RelayDeps = {
    ...(options.noLive ? {} : { live }),
    db,
    bucket: worldBucket(bucket, options),
    platform,
    clock,
    pepper: new Uint8Array(32).fill(9),
    gates: options.gates ?? [
      inviteGate({ platform, invite: FAKE_INVITE }),
      openGate({ platform, terms: TEST_OPEN }),
      ...(options.attest ? [fakeAppAttestGate(platform)] : []),
    ],
    log: (entry) => void logs.push(entry),
    alert: (kind, numbers) => void alerts.push({ kind, numbers }),
  };
  const relay = createRelay(deps);
  return {
    origin: FAKE_ORIGIN,
    invite: FAKE_INVITE,
    async fetch(input, init) {
      const request =
        input instanceof Request && init === undefined
          ? input
          : new Request(input instanceof URL ? input.href : input, init);
      const answer = await relay.fetch(await relayRequestOf(request), {
        waitUntil: (promise) => void pending.push(promise),
      });
      return responseOf(answer);
    },
    advance: (ms) => void (now += ms),
    now: () => now,
    async settled() {
      while (pending.length > 0) await Promise.allSettled(pending.splice(0));
    },
    async cron(daily, budget = {}) {
      const ran = await relay.cron(daily, { ...DEFAULT_BUDGET, ...budget });
      if (ran === null) throw new Error("the relay is off: its crons don't run");
      return ran;
    },
    objects: async () => [...bucket.objects.keys()].sort(),
    rows: async <T>(sql: string, ...values: (string | number | null)[]) =>
      (
        await db
          .prepare(sql)
          .bind(...values)
          .all<T>()
      ).results,
    plant: async (key, bytes) => void bucket.objects.set(key, { bytes, version: 0, uploaded: now }),
    flush: async () => void (await relay.flush()),
    isolate: () => isolateOver(createRelay(deps), pending),
    alerts,
    countsRows: false,
    db,
    bucket,
    logs,
    live,
    async connectLive(authorization) {
      const headers = new Headers({ authorization, upgrade: "websocket", origin: FAKE_ORIGIN });
      const request: RelayRequest = {
        method: "GET",
        path: `${SYNC_PREFIX}${LIVE_ROUTE}`,
        header: (name) => headers.get(name),
        text: "",
        body: null,
      };
      const answer = await relay.fetch(request, { waitUntil: (promise) => void pending.push(promise) });
      return { status: answer.status, end: (answer.upgraded as FakeLiveEnd | undefined) ?? null };
    },
  };
}
