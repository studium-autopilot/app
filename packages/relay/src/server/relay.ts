/**
 * The relay's server: its routes under `/v1/sync/` and its crons. The Worker mounts it (`apps/connector`, behind the switch
 * `SYNC_RELAY`), the fake runs it on sql.js and memory (`testing/fake`). Every answer is JSON or a body with `Cache-Control:
 * no-store`; nothing sets a cookie or redirects. The log gets the route and the status, never an id, label, name or token.
 * A relay is one isolate's: it counts the relay's day in memory (`ledger.ts`) and meets every request with the brake first
 * (`admission.ts`), so a relay over its budget refuses before D1.
 */
import { addDays } from "@studium-autopilot/core";
import { SYNC_PREFIX } from "../protocol";
import { admit, credentialKey, offRefusal, UNAUTHENTICATED_ROUTES } from "./admission";
import { BUDGETS, chargedCounts, openShareNumbers, openShareUsed, type Step } from "./budgets";
import { secondsUntil, utcDay, type RelayDeps, type RequestContext, type RequestUsage } from "./deps";
import { deviceUse } from "./deviceUse";
import { getRoute, listRoute } from "./files";
import { refusal, type RelayRequest, type RelayResponse } from "./http";
import { JOINS, runJanitor, type Budget, type JanitorReport } from "./janitor";
import { budgetCounts, createLedger, openCounts, type BrakeRow, type DayTotals, type Ledger } from "./ledger";
import { claimJoinRoute, clearExpiredJoins, labelRoute, openJoinRoute, removeDeviceRoute } from "./members";
import { LIVE_ROUTE } from "../live";
import { liveRoute } from "./live";
import { metered } from "./meter";
import { authProbes } from "./probes";
import { putRoute } from "./put";
import { challengeRoute, createRoute, deleteSpaceRoute } from "./space";
import { rowsOf, type RelayBucket } from "./storage";
import { runSweep, type SweepReport } from "./sweep";

type Handler = (
  deps: RelayDeps,
  request: RelayRequest,
  context: RequestContext,
  part: string,
) => Promise<RelayResponse>;

/** Each path's methods; `:` marks the path's last part, handed to the handler (a pathId or a slot). */
const ROUTES: Record<string, Record<string, [string, Handler]>> = {
  challenge: { POST: ["challenge", (deps, request) => challengeRoute(deps, request)] },
  space: {
    POST: ["space", (deps, request) => createRoute(deps, request)],
    DELETE: ["space_delete", (deps, request, context) => deleteSpaceRoute(deps, request, context)],
  },
  join: { POST: ["join", (deps, request) => openJoinRoute(deps, request)] },
  "join/claim": { POST: ["join_claim", (deps, request) => claimJoinRoute(deps, request)] },
  label: { PUT: ["label", (deps, request) => labelRoute(deps, request)] },
  files: { GET: ["list", (deps, request) => listRoute(deps, request)] },
  "files/:": {
    GET: ["get", (deps, request, _context, part) => getRoute(deps, request, part)],
    PUT: ["put", (deps, request, context, part) => putRoute(deps, request, part, context)],
  },
  [LIVE_ROUTE]: { GET: ["live", (deps, request) => liveRoute(deps, request)] },
  "devices/:": {
    DELETE: ["device_delete", (deps, request, context, part) => removeDeviceRoute(deps, request, part, context)],
  },
};

/** Every route as `<METHOD> <path>`, `:` for a path's last part: the workerd smoke test calls each. */
export const relayRoutes = (): string[] =>
  Object.entries(ROUTES).flatMap(([path, methods]) =>
    Object.keys(methods).map((method) => `${method} ${SYNC_PREFIX}${path}`),
  );

function routeOf(path: string): { methods: Record<string, [string, Handler]>; part: string } | null {
  if (!path.startsWith(SYNC_PREFIX)) return null;
  const rest = path.slice(SYNC_PREFIX.length);
  const exact = ROUTES[rest];
  if (exact) return { methods: exact, part: "" };
  const slash = rest.lastIndexOf("/");
  const methods = slash > 0 ? ROUTES[`${rest.slice(0, slash)}/:`] : undefined;
  const part = rest.slice(slash + 1);
  return methods && part !== "" ? { methods, part } : null;
}

/** The janitor's budget, and the sweep's list calls a run and keys a call (R2's most, 1,000, unless a test lists fewer). */
export type CronBudget = Budget & { sweepPages: number; sweepPageSize?: number };

/** The relay's day as the hourly check judges it: its counts, this isolate's included, and the brake row. */
export interface RelayReading {
  totals: DayTotals;
  brake: BrakeRow;
}

export interface Relay {
  fetch(request: RelayRequest, context: RequestContext): Promise<RelayResponse>;
  /**
   * Every cron: expired joins, abandoned claims, the retention, and the sweep while a pass is due; the daily one deletes old day
   * rows too. Both stop at what is left of the relay's rows written (the expired joins come before it), add what they used to the
   * day, and do nothing but the expired joins at the brake's step 3 (null).
   */
  cron(daily: boolean, budget: CronBudget): Promise<{ janitor: JanitorReport; sweep: SweepReport | null } | null>;
  /** Adds this isolate's counts to the day row now; null when D1 refused (they are kept). */
  flush(): Promise<DayTotals | null>;
  /** The day after a flush, and the brake row; null when D1 refused. */
  reading(): Promise<RelayReading | null>;
  /** Raises the brake to `step` until `until` (layer 2's shared limits, named in `reasons`); true when it rose. */
  brake(step: Step, reasons: string, until: number): Promise<boolean>;
}

/** Day rows kept: past the 31 days R2's operations are counted over. */
const DAYS_KEPT = 40;

type Answered = { name: string; response: RelayResponse; authenticated: boolean };
type Standing = Awaited<ReturnType<Ledger["current"]>>;

export function createRelay(deps: RelayDeps): Relay {
  const ledger = createLedger(deps);
  const devices = deviceUse();
  const probes = authProbes();
  /** The UTC day this isolate announced the `open` spaces' share as used up. */
  let announced = "";
  const without = (name: string, response: RelayResponse): Answered => ({ name, response, authenticated: false });

  async function answer(standing: Standing, request: RelayRequest, context: RequestContext): Promise<Answered> {
    if (standing.step === 3) return without("off", offRefusal(deps, standing));
    // A browser's request is refused before anything is read, as on the connector's `/v1/*`: no device sends an Origin, except with
    // a WebSocket, where React Native always sets one; a browser's can't carry the credential that one needs.
    if (request.header("origin") !== null && request.path !== `${SYNC_PREFIX}${LIVE_ROUTE}`)
      return without("origin", refusal(403, "forbidden"));
    const route = routeOf(request.path);
    if (route === null) return without("unknown", refusal(404, "not_found"));
    const handler = route.methods[request.method];
    if (!handler)
      return without(
        "unknown",
        refusal(405, "method_not_allowed", {}, { allow: Object.keys(route.methods).join(", ") }),
      );
    const [name, handle] = handler;
    const key = credentialKey(request);
    const standingNow = {
      step: standing.step,
      until: standing.until,
      unauthenticated: standing.totals.unauthenticated,
    };
    const admission = admit(deps, standingNow, name, key === null ? null : devices.refused(key, deps.clock.now()));
    // Refused before D1, so its credential, if any, was never checked: it counts as one without.
    if (admission.kind === "refused") return without(name, admission.response);
    // Past the unauthenticated budget, credentials no device of this isolate's holds are checked in D1 only a few a minute: the
    // whole credential, so a forged token for a known slot is one of them.
    const now = deps.clock.now();
    const credential =
      key === null || UNAUTHENTICATED_ROUTES.has(name) ? null : (request.header("authorization") ?? "").trim();
    const probing = credential !== null && standingNow.unauthenticated >= BUDGETS.unauthenticated;
    if (probing && !probes.allowed(credential, now)) {
      return without(
        name,
        refusal(503, "relay_paused", {}, { "retry-after": secondsUntil(deps, probes.windowEnds()) }),
      );
    }

    const meter = metered(ledger.db, () => countOpenRows());
    const day = utcDay(deps);
    const open = openCounts(standing.totals);
    const openPaused = openShareUsed(open);
    if (openPaused && announced !== day) {
      announced = day;
      deps.alert?.("relay_open_share_used", openShareNumbers(open));
    }
    const scope = devices.forRequest(day, openPaused);
    let r2Reads = 0;
    const bucket: RelayBucket = { ...deps.bucket, get: (objectKey) => (r2Reads++, deps.bucket.get(objectKey)) };
    // As soon as D1 answers, as the day's rows are (`ledger.db`), never at the request's end: an upload may take minutes, and
    // until then its rows would count as the attested spaces', or past midnight on the wrong day.
    const taken = { rowsRead: 0, rowsWritten: 0 };
    const countOpenRows = () => {
      if (!scope.open()) return;
      const { rowsRead, rowsWritten } = meter.usage;
      ledger.add({ openRowsRead: rowsRead - taken.rowsRead, openRowsWritten: rowsWritten - taken.rowsWritten });
      Object.assign(taken, { rowsRead, rowsWritten });
    };
    const usage: RequestUsage = {
      ...scope.usage,
      open() {
        scope.usage.open();
        countOpenRows();
      },
    };
    let response: RelayResponse;
    try {
      response = await handle({ ...deps, db: meter.db, bucket, usage }, request, context, route.part);
    } catch {
      response = refusal(500, "server_error");
    }
    ledger.add({ r2Reads });
    if (scope.open()) ledger.add({ openRequests: 1, openR2Reads: r2Reads });
    const device = scope.device();
    if (device !== null) devices.addRowsRead(device, day, meter.usage.rowsRead);
    if (credential !== null && (device !== null || probing)) probes.settled(credential, device !== null, now);
    return { name, response, authenticated: device !== null };
  }

  return {
    async fetch(request, context) {
      const standing = await ledger.current();
      const { name, response, authenticated } = await answer(standing, request, context);
      // A request without a valid credential (an unknown path, a refused Origin, a refused or missing credential, the three routes
      // no credential carries, the answers while off) counts into the day's requests only while those are within their own
      // budget, so a flood of them can't use up the devices' share; past it, the three routes are refused as well.
      if (authenticated) ledger.add({ requests: 1 });
      else
        ledger.add({
          unauthenticated: 1,
          requests: standing.totals.unauthenticated >= BUDGETS.unauthenticated ? 0 : 1,
        });
      deps.log({ relay: name, status: response.status });
      context.waitUntil(ledger.settle());
      return response;
    },
    async cron(daily, budget) {
      const standing = await ledger.current();
      // Step 3 skips the janitor and the sweep, but not the joins whose 10 minutes passed: the privacy policy keeps a code's
      // wrapped key up to about an hour after them, and clearing them is one statement through the partial index of open joins.
      if (standing.step === 3) {
        await clearExpiredJoins({ ...deps, db: ledger.db }, JOINS.perRun).catch(() =>
          deps.log({ relay_cron: "joins_failed" }),
        );
        return null;
      }
      const meter = metered(ledger.db);
      const own: RelayDeps = { ...deps, db: meter.db };
      // The janitor stops at what is left of the relay's rows written: it goes on tomorrow rather than take the connector's share.
      const charged = chargedCounts(budgetCounts(standing.totals), openCounts(standing.totals));
      const left = Math.max(0, BUDGETS.rowsWritten - charged.rowsWritten);
      const rowsWritten = Math.min(budget.rowsWritten, left);
      const janitor = await runJanitor(own, { ...budget, rowsWritten });
      // The sweep comes after the janitor, also after one that stopped at its statements (the tally counts both at their most), and
      // only while the rows written leave room for its one write: a janitor that keeps stopping at its statements would otherwise
      // hold the sweep back for days.
      const sweep =
        rowsWritten - janitor.usage.rowsWritten >= 1
          ? await runSweep(own, budget.sweepPages, budget.sweepPageSize)
          : null;
      if (daily)
        await own.db
          .prepare("DELETE FROM relay_day WHERE day < ?1")
          .bind(addDays(utcDay(deps), -DAYS_KEPT))
          .run();
      ledger.add({ r2Lists: sweep?.pages ?? 0 });
      await ledger.flush();
      return { janitor, sweep };
    },
    flush: () => ledger.flush(),
    async reading() {
      const totals = await ledger.flush();
      if (totals === null) return null;
      try {
        const [row] = await rowsOf<BrakeRow>(
          ledger.db.prepare("SELECT step, until, reasons FROM relay_brake WHERE id = 1"),
        );
        return row ? { totals, brake: row } : null;
      } catch {
        return null;
      }
    },
    brake: (step, reasons, until) => ledger.raise(step, reasons, until),
  };
}
