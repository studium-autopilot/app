/**
 * The sync relay in the connector's Worker (docs/relay.md): `/v1/sync/*` goes to `@studium-autopilot/relay/server`, mounted here
 * and not in `packages/connector`, which the relay's package imports. The switch is `SYNC_RELAY`: unless it is `on` (it is unset
 * in `wrangler.toml`, so off in production), these paths go on to the connector, which knows none of them (404), and
 * the crons leave the relay's database alone. On, the relay needs its D1 (`RELAY`), its bucket (`SYNC`) and the pepper, else it
 * answers 503. Its creation gates follow the connector's switches: the invite when `INVITE` is set, and an attested gate for
 * each attester the Worker's registry has usable (`attesters.ts`), the same the link gate takes, read again before each request,
 * so a kind that went stale (`android-key`'s status list) is off here exactly when it is off there; and `open` while `SYNC_OPEN`
 * names its work (`openSwitches.ts`), outside that registry, so its spaces are `open`, never `attested`. A brake step an isolate sets
 * is noted for the alert mail at once; the crons add the relay's part of the health check (`relayHealth.ts`), which asks
 * Cloudflare's analytics hourly whenever their token is set, the relay on or off.
 */
import type { Attester, Platform, WorkTerms } from "@studium-autopilot/connector";
import { systemClock, type Clock } from "@studium-autopilot/core";
import {
  attestedGate,
  createRelay,
  inviteGate,
  LIMITS,
  openGate,
  SYNC_PREFIX,
  type Relay,
  type RelayDb,
  type RelayRequest,
  type RelayResponse,
  type SpaceGate,
} from "@studium-autopilot/relay/server";
import type { Fetcher } from "./analytics";
import type { Finding } from "./healthRules";
import type { OpenEnv } from "./openSwitches";
import { readCapped } from "./outbound";
import { relayFindings } from "./relayHealth";
import { r2SyncBucket, type R2SyncBucket } from "./relayBucket";
import { relayLive, type SpaceHubs } from "./syncSpace";

export interface RelayEnv extends OpenEnv {
  /** The relay's own D1 database (`--jurisdiction eu`), its index and counters. */
  RELAY?: RelayDb;
  /** The relay's bucket of sealed files (`--jurisdiction eu`). */
  SYNC?: R2SyncBucket;
  /** The spaces' hubs for the live channel (`syncSpace.ts`); absent, devices look for changes now and then instead. */
  LIVE?: SpaceHubs;
  /** `local` where the hubs run in Miniflare, which knows no jurisdictions; anything else, or unset, keeps them in the EU. */
  LIVE_IN?: string;
  /** `on` switches the relay's routes and crons on; anything else, or unset, leaves them off. */
  SYNC_RELAY?: string;
  /** Cloudflare's read-only analytics token (Account Analytics: Read), a Worker secret: layer 2 of the relay's brake. */
  CF_ANALYTICS_TOKEN?: string;
  /** The account the token reads, 32 hex digits; not a secret, set beside the token. */
  CF_ACCOUNT_ID?: string;
}

/**
 * What one cron run of the relay's janitor and sweep may use. The 40 statements are the janitor's alone: seven spaces a run, so a
 * day's 25 runs delete more than a day creates, and with every other part of the run far below the 1,000 D1 queries an invocation
 * may make (docs/relay.md). The rows keep a day of nothing but deletions, beside the `open` spaces' share, below where the brake
 * stops new devices. Both are held by `relayCleanup.test.ts`.
 */
export const RELAY_CRON_BUDGET = { statements: 40, rowsWritten: 550, sweepPages: 3 } as const;

export interface MountConfig<E> {
  platform: Platform;
  pepperOf(env: E): Uint8Array | null;
  inviteOf(env: E): string | null;
  /** The attesters usable in `env` now: the registry's live list (`Switched.attesters`). */
  attestersOf(env: E): readonly Attester[];
  /** The work `SYNC_OPEN` asks of a device without an attestation; null while it is off (`openSwitches.ts`). */
  openOf(env: E): WorkTerms | null;
  log(entry: Record<string, unknown>): void;
  /** A brake step an isolate set, for the alert mail (`relay_new_paused`, `relay_writes_paused`, `relay_off`). */
  alert?(env: E, finding: Finding): void;
  /** Cloudflare's GraphQL API for the hourly analytics; the Worker's `fetch` unless a test stubs it. */
  fetcher?: Fetcher;
  clock?: Clock;
}

/** A Worker `Request` as the relay reads it: a file PUT's body unread, any other body read up to 64 KB (null past it). */
async function relayRequestOf(request: Request): Promise<RelayRequest | null> {
  const path = new URL(request.url).pathname;
  const streamed = request.method === "PUT" && path.startsWith(`${SYNC_PREFIX}files/`);
  const read =
    streamed || request.method === "GET" || request.method === "HEAD"
      ? new Uint8Array()
      : await readCapped(request, LIMITS.bodyBytes);
  if (read === null) return null;
  return {
    method: request.method,
    path,
    header: (name) => request.headers.get(name),
    text: new TextDecoder().decode(read),
    body: streamed ? request.body : null,
  };
}

const responseOf = (answer: RelayResponse) =>
  (answer.upgraded as Response | undefined) ??
  new Response(
    answer.body === null ? null : typeof answer.body === "string" ? answer.body : (answer.body.stream as BodyInit),
    { status: answer.status, headers: answer.headers },
  );

export function relayMount<E extends RelayEnv & object>(config: MountConfig<E>) {
  const clock = config.clock ?? systemClock;
  const relays = new WeakMap<E, Relay | null>();
  // Per environment, the array the relay holds as its gates, kept equal to the attesters usable now, `open` and the invite.
  const gateLists = new WeakMap<E, { gates: SpaceGate[]; fixed: SpaceGate[] }>();
  const attestedGates = new WeakMap<Attester, SpaceGate>();
  const gatesOf = (env: E): SpaceGate[] => {
    let list = gateLists.get(env);
    if (!list) {
      const invite = config.inviteOf(env);
      const open = config.openOf(env);
      const fixed = [
        ...(open ? [openGate({ platform: config.platform, terms: open })] : []),
        ...(invite ? [inviteGate({ platform: config.platform, invite })] : []),
      ];
      gateLists.set(env, (list = { gates: [], fixed }));
    }
    const attested = config.attestersOf(env).map((attester) => {
      let gate = attestedGates.get(attester);
      if (!gate) attestedGates.set(attester, (gate = attestedGate({ platform: config.platform, clock, attester })));
      return gate;
    });
    list.gates.splice(0, list.gates.length, ...attested, ...list.fixed);
    return list.gates;
  };
  const relayOf = (env: E): Relay | null => {
    if (!relays.has(env)) {
      const pepper = config.pepperOf(env);
      const gates = gatesOf(env);
      const ready = pepper && env.RELAY && env.SYNC;
      const alert = (kind: string, numbers: Record<string, number>) => config.alert?.(env, { name: kind, ...numbers });
      relays.set(
        env,
        ready
          ? createRelay({
              db: env.RELAY as RelayDb,
              bucket: r2SyncBucket(env.SYNC as R2SyncBucket, clock),
              platform: config.platform,
              clock,
              pepper,
              gates,
              ...(env.LIVE ? { live: relayLive(env.LIVE, env.LIVE_IN !== "local") } : {}),
              log: config.log,
              alert,
            })
          : null,
      );
    }
    return relays.get(env) ?? null;
  };

  return {
    /** Whether the relay answers `request`: one of its paths, with the switch on. */
    handles: (request: Request, env: E): boolean =>
      env.SYNC_RELAY === "on" && new URL(request.url).pathname.startsWith(SYNC_PREFIX),
    async fetch(request: Request, env: E, context?: { waitUntil(promise: Promise<unknown>): void }): Promise<Response> {
      const relay = relayOf(env);
      if (relay === null)
        return Response.json({ error: "relay_off" }, { status: 503, headers: { "cache-control": "no-store" } });
      gatesOf(env);
      const incoming = await relayRequestOf(request);
      if (incoming === null)
        return Response.json({ error: "too_large" }, { status: 413, headers: { "cache-control": "no-store" } });
      return responseOf(
        await relay.fetch(incoming, context ?? { waitUntil: (promise) => void promise.catch(() => undefined) }),
      );
    },
    /** The relay's part of a cron run, after the connector's: nothing while the switch is off, nor while the relay is off. */
    async cron(env: E, daily: boolean): Promise<void> {
      if (env.SYNC_RELAY !== "on") return;
      const relay = relayOf(env);
      if (relay === null) return;
      const ran = await relay.cron(daily, RELAY_CRON_BUDGET);
      if (ran === null) return config.log({ relay_cron: daily ? "daily" : "hourly", skipped: "relay_off" });
      const { joins, released, devices, lone, open, stopped, usage } = ran.janitor;
      config.log({
        relay_cron: daily ? "daily" : "hourly",
        joins,
        released,
        devices,
        lone,
        open,
        stopped,
        rows_written: usage.rowsWritten,
        swept: ran.sweep?.deleted ?? 0,
      });
    },
    /** The relay's findings for the cron's health check (`relayHealth.ts`); never rejects. */
    findings(env: E, daily: boolean): Promise<Finding[]> {
      const on = env.SYNC_RELAY === "on";
      const fetcher: Fetcher = config.fetcher ?? ((input, init) => fetch(input, init));
      return relayFindings({
        env,
        relay: on ? relayOf(env) : null,
        on,
        fetcher,
        now: clock.now(),
        hourly: !daily,
      }).catch(() => [{ name: "analytics_failed", reason: "other" }]);
    },
  };
}
