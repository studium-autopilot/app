/**
 * The app's side of the plan inbox (`linkApi.ts`, `planApi.ts`) over a store that keeps links in memory and the plan inbox of
 * `plan/testing.ts`: the header is followed on every call and taken only by a store with the plan inbox, the listings name the changes only for a link
 * that announced it, and `GET`/`DELETE /v1/plan/<id>` serve and remove one. On D1: `apps/connector`.
 */
import { describe, expect, it } from "vitest";
import { base64url } from "../bytes";
import { DECKS_HEADER, PLAN_HEADER, planEntriesOf } from "../client/contract";
import type { ServerDeps } from "../deps";
import { hashSecret } from "../keys";
import { memoryPlanInbox } from "../plan/testing";
import type { ConnectorStore, LinkRecord, PlanRecord } from "../store";
import { fixedClock, MONDAY_MS, nodePlatform, request } from "../testing";
import { sweep } from "./janitor";
import { linkApi } from "./linkApi";

const platform = nodePlatform();
const LINK = "link-aaaaaaaaaaaaaaaaa";
const SECRET = "s".repeat(43);
const DAY_MS = 86_400_000;
/** The headers of an app at consent 3, and of one at consent 2 (decks only). */
const APP = { [DECKS_HEADER]: "1", [PLAN_HEADER]: "1" };
const DECKS = { [DECKS_HEADER]: "1" };

async function server(options: { plan: boolean; plans: boolean; invite?: string; decks?: boolean }) {
  const link: LinkRecord = {
    id: LINK,
    credentialHash: await hashSecret(platform, `${LINK}.${SECRET}`),
    createdAt: MONDAY_MS,
    pairedAt: MONDAY_MS,
    codeDay: null,
    codesToday: 0,
    seenAt: MONDAY_MS,
    snapshot: null,
    uploadedAt: null,
    checkedAt: null,
    uploadDay: null,
    uploadsToday: 0,
    lastUploadAt: null,
    decks: options.decks ?? true,
    plan: options.plan,
  };
  const inbox = memoryPlanInbox();
  const calls = { announcePlan: 0, served: 0, created: [] as unknown[] };
  const store = {
    link: async (id: string) => (id === LINK ? { ...link } : null),
    grantsOf: async () => [],
    checked: async () => undefined,
    announceDecks: async () => undefined,
    inbox: { listed: async () => [] },
    usage: async () => ({ links: 0, bytes: 0 }),
    createLink: async (made: unknown) => (calls.created.push(made), "created"),
    putPairing: async () => true,
    sweep: async () => ({ pending: 0, grants: 0, links: 0, clients: 0 }),
    ...(options.plans
      ? {
          plans: { ...inbox.store, served: (...args: Parameters<typeof inbox.store.served>) => (calls.served++, inbox.store.served(...args)) },
          announcePlan: async (_id: string, on: boolean) => {
            calls.announcePlan++;
            link.plan = on;
          },
        }
      : {}),
  } as unknown as ConnectorStore;
  const deps = { store, platform, clock: fixedClock(), pepper: new Uint8Array(32), invite: options.invite ?? null } as unknown as ServerDeps;
  const call = async (method: string, path: string, headers: Record<string, string> = {}, body?: unknown) => {
    const answer = await linkApi(deps, request({ method, url: `https://x.example${path}`, headers: { authorization: `Bearer ${LINK}.${SECRET}`, ...headers }, body }), path);
    return { status: answer?.status, body: answer?.body ? (JSON.parse(answer.body) as Record<string, unknown>) : null };
  };
  const put = (id: string, sentAt: number) =>
    inbox.entries.push({ id, linkId: LINK, grantId: "grant-1", sentAt, expiresAt: sentAt + 7 * DAY_MS, sealed: new Uint8Array([1, 2, 3]) } satisfies PlanRecord);
  return { call, calls, inbox, put, store };
}

describe("the plan inbox on the app's routes", () => {
  it("follows the header, and names the changes waiting, oldest first, in every listing while the app announces it", async () => {
    const { call, calls, put } = await server({ plan: false, plans: true });
    expect((await call("GET", "/v1/link", DECKS)).body).not.toHaveProperty("plan");
    put("plan-1aaaaaaaaaaaaaaaa", MONDAY_MS - 2_000);
    put("plan-2aaaaaaaaaaaaaaaa", MONDAY_MS - 1_000);
    const first = await call("GET", "/v1/link", APP);
    expect(planEntriesOf(first.body?.plan)).toEqual([
      { id: "plan-1aaaaaaaaaaaaaaaa", connection: "grant-1", sent: MONDAY_MS - 2_000, expires: MONDAY_MS - 2_000 + 7 * DAY_MS },
      { id: "plan-2aaaaaaaaaaaaaaaa", connection: "grant-1", sent: MONDAY_MS - 1_000, expires: MONDAY_MS - 1_000 + 7 * DAY_MS },
    ]);
    expect((await call("POST", "/v1/snapshot/checked", APP)).body?.plan).toHaveLength(2);
    expect(calls.announcePlan).toBe(1);
    // A build that doesn't apply them, installed over this one, is listed none; the changes wait for the build that does.
    expect((await call("POST", "/v1/snapshot/checked", DECKS)).body).not.toHaveProperty("plan");
    expect((await call("GET", "/v1/link", APP)).body?.plan).toHaveLength(2);
    expect(calls.announcePlan).toBe(3);
  });

  it("leaves a link as it was on a store without the plan inbox: no announcement, no plan in the answers, no route", async () => {
    const { call, calls } = await server({ plan: false, plans: false });
    const answer = await call("GET", "/v1/link", { [PLAN_HEADER]: "1" });
    expect([answer.status, "plan" in (answer.body ?? {}), calls.announcePlan]).toEqual([200, false, 0]);
    expect((await call("GET", "/v1/plan/plan-1aaaaaaaaaaaaaaaa", APP)).status).toBe(404);
  });

  it("serves a change with its blob, deletes it once, and answers 404 for one that isn't there", async () => {
    const { call, put, inbox } = await server({ plan: true, plans: true });
    put("plan-1aaaaaaaaaaaaaaaa", MONDAY_MS - 1_000);
    const served = await call("GET", "/v1/plan/plan-1aaaaaaaaaaaaaaaa", APP);
    expect(served).toEqual({
      status: 200,
      body: { id: "plan-1aaaaaaaaaaaaaaaa", connection: "grant-1", sent: MONDAY_MS - 1_000, expires: MONDAY_MS - 1_000 + 7 * DAY_MS, sealed: base64url(new Uint8Array([1, 2, 3])) },
    });
    expect((await call("DELETE", "/v1/plan/plan-1aaaaaaaaaaaaaaaa", APP)).status).toBe(204);
    expect((await call("DELETE", "/v1/plan/plan-1aaaaaaaaaaaaaaaa", APP)).status).toBe(404);
    expect((await call("GET", "/v1/plan/plan-1aaaaaaaaaaaaaaaa", APP)).status).toBe(404);
    expect((await call("GET", "/v1/plan/..", APP)).status).toBe(404);
    expect((await call("PUT", "/v1/plan/plan-1aaaaaaaaaaaaaaaa", APP)).status).toBe(404);
    expect(inbox.entries).toHaveLength(0);
  });

  it("never looks up an id of another shape than the store's ids", async () => {
    const { call, calls } = await server({ plan: true, plans: true });
    for (const id of ["..", "x", "plan-1aaaaaaaaaaaaaaaa%2F", "plan-1aaaaaaaaaaaaaaaaaa"]) expect((await call("GET", `/v1/plan/${id}`, APP)).status, id).toBe(404);
    expect(calls.served).toBe(0);
    await call("GET", "/v1/plan/plan-1aaaaaaaaaaaaaaaa", APP);
    expect(calls.served).toBe(1);
  });

  it("serves and deletes no change for a link whose app didn't announce the plan inbox", async () => {
    const { call, calls, put, inbox } = await server({ plan: false, plans: true });
    put("plan-1aaaaaaaaaaaaaaaa", MONDAY_MS - 1_000);
    expect((await call("GET", "/v1/plan/plan-1aaaaaaaaaaaaaaaa", DECKS)).status).toBe(404);
    expect((await call("DELETE", "/v1/plan/plan-1aaaaaaaaaaaaaaaa", DECKS)).status).toBe(404);
    expect([calls.served, inbox.entries.length]).toEqual([0, 1]);
  });

  it("takes the plan announcement only on a link whose app shows decks, as the plan tier lists send_flashcards too", async () => {
    const { call, calls } = await server({ plan: false, plans: true, decks: false });
    expect((await call("GET", "/v1/link", { [PLAN_HEADER]: "1" })).body).not.toHaveProperty("plan");
    expect(calls.announcePlan).toBe(0);
    const both = await call("GET", "/v1/link", { [PLAN_HEADER]: "1", [DECKS_HEADER]: "1" });
    expect([both.body?.plan, calls.announcePlan]).toEqual([[], 1]);
  });

  it("makes a new link with the announcement it came with", async () => {
    const { call, calls } = await server({ plan: false, plans: true, invite: "invite-123" });
    const body = { key: base64url(new Uint8Array(32).fill(1)), upload_secret: base64url(new Uint8Array(32).fill(2)), invite: "invite-123" };
    await call("POST", "/v1/link", { "content-type": "application/json", [PLAN_HEADER]: "1", [DECKS_HEADER]: "1" }, body);
    await call("POST", "/v1/link", { "content-type": "application/json", [PLAN_HEADER]: "1" }, body);
    await call("POST", "/v1/link", { "content-type": "application/json" }, body);
    expect(calls.created).toEqual([
      expect.objectContaining({ decks: true, plan: true }),
      expect.objectContaining({ decks: false, plan: false }),
      expect.objectContaining({ decks: false, plan: false }),
    ]);
  });

  it("sweeps the changes that ran out, and counts none on a store without the plan inbox", async () => {
    const withPlans = await server({ plan: true, plans: true });
    withPlans.put("plan-1aaaaaaaaaaaaaaaa", MONDAY_MS - 8 * DAY_MS);
    withPlans.put("plan-2aaaaaaaaaaaaaaaa", MONDAY_MS - DAY_MS);
    const counts = await sweep({ ...withPlans.store, inbox: { deleteExpired: async () => 0 } } as unknown as ConnectorStore, fixedClock());
    expect([counts.planChanges, withPlans.inbox.entries.map((entry) => entry.id)]).toEqual([1, ["plan-2aaaaaaaaaaaaaaaa"]]);
    const without = await server({ plan: false, plans: false });
    expect((await sweep({ ...without.store, inbox: { deleteExpired: async () => 0 } } as unknown as ConnectorStore, fixedClock())).planChanges).toBe(0);
  });
});
