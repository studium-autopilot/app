/**
 * The store with a Lernplan change waiting at the stand-in connector (`native/webConnectorPlan.ts`), for the plan-change tests:
 * what the plan shows of S100, the requests to the plan inbox, and HTTP in front of the stand-in that holds listings or loses
 * `DELETE`s or serves changes of a test's own (`inbox`), set on a store already linked (`intercept`) or on one opened again
 * (`reopen`).
 */
import { base64url, fromBase64url, sealPlanChange, type AppHttp, type PlanChange } from "@studium-autopilot/connector/client";
import type { Clock } from "@studium-autopilot/core";
import type { SqlParams } from "../../data/db";
import { openNodeDb } from "../../data/testing/nodeDb";
import { WEB_PLAN_ID } from "../../native/webConnectorPlan";
import type { WebConnectorStart } from "../../native/webConnector";
import { createAppStore, type AppStoreHandle } from "../appStore";
import { closeStore, linked, NOON, platform } from "./connectorStore";

export { WEB_PLAN_ID };

type Linked = Awaited<ReturnType<typeof linked>>;

/** S100's chapter `n` (1–8) is ticked as understood, by its own tick. */
export const ticked = (store: AppStoreHandle, n: number) =>
  store.getSnapshot().plan.modules.find((module) => module.moduleCode === "S100")?.chapters[n - 1]?.ticked ?? false;

/** S100's chapters 1–8, ticked or not. */
export const s100 = (store: AppStoreHandle) => [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ticked(store, n));

export const share = (store: AppStoreHandle) => store.getSnapshot().plan.settings.sharePercent;

/** How often the app fetched the change, and asked to delete it. */
export const fetches = (server: Linked["server"]) => server.routes().filter((route) => route === `GET /v1/plan/${WEB_PLAN_ID}`).length;
export const deletes = (server: Linked["server"]) => server.routes().filter((route) => route === `DELETE /v1/plan/${WEB_PLAN_ID}`).length;

/** The demo's S100 before any change: chapters 1 and 2 ticked. */
export const BEFORE = [true, true, false, false, false, false, false, false];
/** After the `plan` state's change: 3, 4 and 5 too. */
export const AFTER = [true, true, true, true, true, false, false, false];

/** Puts `wrap` in front of the stand-in's HTTP of a store already linked: the client reads it at every call. */
export function intercept(server: Linked["server"], wrap: (inner: AppHttp) => AppHttp): void {
  server.deps.http = wrap(server.deps.http);
}

/**
 * Listings whose answers the server already sent but that arrive only when `deliver` is called, oldest first; `hold(n)` holds the
 * next n. `beforeChange` makes each the answer of a moment before the assistant sent the change (none listed). `failDelete`
 * loses every `DELETE` of a change (offline). `held` counts the listings waiting now, for a test to wait until its listing is
 * held rather than a moment of the wall clock.
 */
export function heldListing({ beforeChange = false } = {}) {
  const waiting: (() => void)[] = [];
  let holds = 0;
  let failDelete = false;
  const wrap =
    (inner: AppHttp): AppHttp =>
    async (request) => {
      if (failDelete && request.method === "DELETE" && request.url.includes("/v1/plan/")) return null;
      const answer = await inner(request);
      if (holds > 0 && answer && request.method === "GET" && request.url.endsWith("/v1/link")) {
        holds -= 1;
        await new Promise<void>((resolve) => waiting.push(resolve));
        if (beforeChange) return { ...answer, body: JSON.stringify({ ...(JSON.parse(answer.body) as object), plan: [] }) };
      }
      return answer;
    };
  return {
    wrap,
    hold: (n = 1) => void (holds += n),
    deliver: () => waiting.shift()?.(),
    failDelete: (fail: boolean) => void (failDelete = fail),
    held: () => waiting.length,
  };
}

/**
 * The plan inbox with changes of a test's own: `send` lists one from the next listing on (sealed with the K the app sent when it
 * linked), by claude.ai unless it names another connection; a `DELETE` takes it off; `failOnce` loses the next fetch of one
 * (offline). Every listing names exactly these, in place of the stand-in's change.
 */
export function inbox(server: Linked["server"]) {
  const changes = new Map<string, { sent: number; change: PlanChange; connection: string }>();
  const failing = new Set<string>();
  const deleted: string[] = [];
  const linking = server.requests.find((request) => request.method === "POST" && request.url.endsWith("/v1/link"));
  const key = fromBase64url((JSON.parse(String(linking?.body)) as { key: string }).key);
  if (!key) throw new Error("no K in the link request");
  const entry = (id: string) => ({ id, connection: changes.get(id)!.connection, sent: changes.get(id)!.sent, expires: NOON + 86_400_000 });
  const wrap =
    (inner: AppHttp): AppHttp =>
    async (request) => {
      const id = /\/v1\/plan\/([^/]+)$/.exec(request.url)?.[1];
      if (id !== undefined) {
        const waiting = changes.get(id);
        if (!waiting) return { status: 404, body: '{"error":"not_found"}', retryAfter: null };
        if (request.method === "GET" && failing.delete(id)) return null;
        if (request.method === "DELETE") {
          changes.delete(id);
          deleted.push(id);
          return { status: 204, body: "", retryAfter: null };
        }
        const linkId = (request.headers?.authorization ?? "").slice("Bearer ".length).split(".")[0] ?? "";
        const sealed = await sealPlanChange(platform, key, linkId, id, waiting.change);
        return { status: 200, body: JSON.stringify({ ...entry(id), sealed: base64url(sealed) }), retryAfter: null };
      }
      const answer = await inner(request);
      if (!answer || answer.status !== 200 || !answer.body.startsWith("{")) return answer;
      const body = JSON.parse(answer.body) as Record<string, unknown>;
      return "plan" in body ? { ...answer, body: JSON.stringify({ ...body, plan: [...changes.keys()].map(entry) }) } : answer;
    };
  return {
    wrap,
    /** `id` is 22 characters, as the server's. */
    send: (id: string, sent: number, change: Omit<PlanChange, "v">, connection = "grant-claude.ai") =>
      void changes.set(id, { sent, change: { v: 1, ...change }, connection }),
    failOnce: (id: string) => void failing.add(id),
    /** The ids deleted so far, in order: the order the app applied them in. */
    deleted: deleted as readonly string[],
  };
}

/** Linked with the change waiting and not applied yet, then closed: a test opens the same install again on its own terms. */
export async function installWithPlan(start: WebConnectorStart = "plan") {
  const first = await linked(start);
  await closeStore(first.store);
  return first;
}

/** The install opened again, with `http` in front of the stand-in and `alive` asked before every statement (`openNodeDb`). */
export async function reopen(first: Linked, http: AppHttp, alive: (sql: string, params: SqlParams) => boolean = () => true) {
  const clock: Clock = { now: () => NOON };
  const store = createAppStore({ ...first.env.deps(clock), connector: { ...first.server.deps, http }, openDb: async () => openNodeDb(first.env.dbPath, alive) });
  await store.ready;
  return store;
}
