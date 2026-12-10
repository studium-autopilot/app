/**
 * The `open` kind through the production Worker's code (`createWorker`) on Miniflare's D1 and R2 (`openSwitches.ts`, A039): off
 * at both sites unless its switch names the work, `SYNC_OPEN` for sync spaces and `LINK_OPEN` for links, each alone; malformed,
 * or asking work that is free or that a phone can't finish within its challenge, off with its alert. On, a challenge names the
 * work and a proof of it makes an `open` space or a link; links through it stop at their own cap of the UTC day, counted with
 * each link at `POST /v1/link` and nowhere else, and one proof makes and counts one link, also sent many times at once and after
 * that link was deleted. It is never an attestation kind: the registry refuses it, and a link's attestation without a kind stays
 * App Attest.
 */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { OPEN_LINKS_PER_DAY } from "@studium-autopilot/connector";
import { linkClientData, solveWork, type WorkTerms } from "@studium-autopilot/connector/client";
import { newToken, openWork } from "@studium-autopilot/relay/testing";
import { createWorker, type Env, type Sources } from "./app";
import { checkedRegistry } from "./attesters";
import { d1Store, type D1Database } from "./d1Store";
import { base64url, INVITE, PEPPER, platform, testDatabase } from "./testing";
import { relayStorage, RELAY_ORIGIN } from "./testingRelay";

const NO_SOURCES = { central: { load: async () => ({ kind: "unavailable" }) }, mensa: { plan: async () => ({ kind: "unavailable" }) } } as unknown as Sources;
const worker = createWorker(() => NO_SOURCES);

let db: D1Database;
let disposeDb: () => Promise<void>;
let relay: Awaited<ReturnType<typeof relayStorage>>;
beforeAll(async () => {
  ({ db, dispose: disposeDb } = await testDatabase());
  relay = await relayStorage();
});
afterAll(async () => {
  await disposeDb();
  await relay.mf.dispose();
});

/** A fresh environment (a fresh reading of the switches), the relay on. */
const envWith = (switches: Partial<Env>): Env => ({ DB: db, RELAY: relay.db, SYNC: relay.r2, PEPPER: base64url(PEPPER), INVITE, SYNC_RELAY: "on", ...switches }) as Env;

let sent = 0;
async function post(env: Env, path: string, body: unknown): Promise<{ status: number; body: Record<string, unknown> }> {
  const headers = { "content-type": "application/json", "cf-connecting-ip": `198.19.${++sent >> 8}.${sent & 255}` };
  const answer = await worker.fetch(new Request(`${RELAY_ORIGIN}${path}`, { method: "POST", headers, body: JSON.stringify(body) }), env, { waitUntil: () => undefined });
  return { status: answer.status, body: (await answer.json()) as Record<string, unknown> };
}

/** Workers Logs' alert lines while `work` runs. */
async function alertsOf<T>(work: () => Promise<T>): Promise<{ result: T; alerts: unknown[] }> {
  const lines: Record<string, unknown>[] = [];
  const spy = vi.spyOn(console, "log").mockImplementation((line: unknown) => void lines.push(JSON.parse(String(line)) as Record<string, unknown>));
  try {
    return { result: await work(), alerts: lines.filter((line) => "alert" in line).map((line) => line.alert) };
  } finally {
    spy.mockRestore();
  }
}

const hashing = { crypto: platform.crypto, utf8Encode: platform.utf8Encode };

/** A link body through `open`: the work over `linkClientData(challenge, U)`, or one for another U (`short`: none that solves it). */
async function openLinkBody(env: Env, other = false) {
  const asked = await post(env, "/v1/link/challenge", { kind: "open" });
  expect(asked.status, JSON.stringify(asked.body)).toBe(200);
  const { challenge, work } = asked.body as { challenge: string; work: WorkTerms };
  const secret = randomBytes(32).toString("base64url");
  const nonces = await solveWork(hashing, linkClientData(challenge, other ? "another secret" : secret), work, async () => undefined);
  return { key: base64url(randomBytes(32)), upload_secret: secret, attestation: { kind: "open", challenge, work: nonces } };
}

async function openSpaceBody(env: Env) {
  const asked = await post(env, "/v1/sync/challenge", { kind: "open" });
  expect(asked.status, JSON.stringify(asked.body)).toBe(200);
  const { challenge, work } = asked.body as { challenge: string; work: WorkTerms };
  const token = newToken();
  return { challenge, token, proof: { kind: "open", work: await openWork(challenge, token, work) } };
}

describe("the open kind's switches", () => {
  it("are off unless set, and set but malformed, free or past a phone's 5 minutes off with their alert: no challenge, no space, no link", async () => {
    const on = envWith({ SYNC_OPEN: "12x4", LINK_OPEN: "12x4" });
    const [space, link] = [await openSpaceBody(on), await openLinkBody(on)];
    const outside = [{ SYNC_OPEN: "1", LINK_OPEN: "25" }, { SYNC_OPEN: "30x16", LINK_OPEN: "5" }];
    for (const switches of [{}, { SYNC_OPEN: "", LINK_OPEN: "" }, { SYNC_OPEN: "on", LINK_OPEN: "yes" }, { SYNC_OPEN: "0", LINK_OPEN: "31" }, { SYNC_OPEN: "8x17", LINK_OPEN: " 8" }, ...outside]) {
      const env = envWith(switches);
      const { result, alerts } = await alertsOf(async () => [
        await post(env, "/v1/sync/challenge", { kind: "open" }),
        await post(env, "/v1/sync/space", space),
        await post(env, "/v1/link/challenge", { kind: "open" }),
        await post(env, "/v1/link", link),
      ]);
      expect(result, JSON.stringify(switches)).toEqual([
        { status: 403, body: { error: "gate_off" } },
        { status: 403, body: { error: "gate_off" } },
        { status: 403, body: { error: "open_off" } },
        { status: 403, body: { error: "open_off" } },
      ]);
      expect(alerts).toEqual("SYNC_OPEN" in switches && switches.SYNC_OPEN !== "" ? ["sync_open_invalid", "link_open_invalid"] : []);
    }
  }, 120_000);

  it("each opens only its own site, its challenge naming the work", async () => {
    const spaces = envWith({ SYNC_OPEN: "12x4" });
    expect((await post(spaces, "/v1/sync/challenge", { kind: "open" })).body.work).toEqual({ bits: 12, parts: 4 });
    const made = await post(spaces, "/v1/sync/space", await openSpaceBody(spaces));
    expect(made.status).toBe(201);
    expect(await relay.db.prepare("SELECT class FROM relay_space WHERE id = ?1").bind(made.body.space as string).all()).toMatchObject({ results: [{ class: "open" }] });
    expect(await post(spaces, "/v1/link/challenge", { kind: "open" })).toEqual({ status: 403, body: { error: "open_off" } });

    const links = envWith({ LINK_OPEN: "11" });
    expect((await post(links, "/v1/link/challenge", { kind: "open" })).body.work).toEqual({ bits: 11, parts: 8 });
    expect((await post(links, "/v1/link", await openLinkBody(links))).status).toBe(201);
    expect(await post(links, "/v1/sync/challenge", { kind: "open" })).toEqual({ status: 403, body: { error: "gate_off" } });
    // A link's attestation without a kind is App Attest's, off here, never `open`'s.
    expect(await post(links, "/v1/link/challenge", {})).toEqual({ status: 403, body: { error: "app_attest_off" } });
    const body = await openLinkBody(links);
    expect(await post(links, "/v1/link", { ...body, attestation: { ...body.attestation, kind: undefined } })).toEqual({ status: 403, body: { error: "app_attest_off" } });
  }, 120_000);

  it("refuses a link whose work is another U's, without an attestation alert; is never a registry kind", async () => {
    const env = envWith({ LINK_OPEN: "12x4" });
    const { result, alerts } = await alertsOf(async () => post(env, "/v1/link", await openLinkBody(env, true)));
    expect([result, alerts]).toEqual([{ status: 403, body: { error: "device_not_verified" } }, []]);
    expect(() => checkedRegistry([{ kind: "open", read: () => ({ kind: "off" }) }])).toThrow("bad kind open");
  }, 120_000);
});

describe("links through open", () => {
  it(`stop at ${OPEN_LINKS_PER_DAY} a UTC day, counted at POST /v1/link: challenges count nothing, other links don't count`, async () => {
    const env = envWith({ LINK_OPEN: "12x4" });
    const day = Math.floor(Date.now() / 86_400_000);
    await db.prepare("UPDATE totals SET open_links_today = 0, open_link_day = 0").run();
    const bodies = [];
    for (let i = 0; i < OPEN_LINKS_PER_DAY + 1; i++) bodies.push(await openLinkBody(env));
    expect(await db.prepare("SELECT open_links_today FROM totals").first()).toEqual({ open_links_today: 0 });
    for (const body of bodies.slice(0, OPEN_LINKS_PER_DAY - 1)) expect((await post(env, "/v1/link", body)).status).toBe(201);
    const racing = await Promise.all(bodies.slice(OPEN_LINKS_PER_DAY - 1, OPEN_LINKS_PER_DAY + 1).map((body) => post(env, "/v1/link", body)));
    expect(racing.map((one) => one.status).sort()).toEqual([201, 503]);
    const { result, alerts } = await alertsOf(async () => post(env, "/v1/link", await openLinkBody(env)));
    expect([result.status, result.body.error, alerts]).toEqual([503, "open_links_today", ["open_links_today"]]);
    // The invite still links, and doesn't count.
    expect((await post(env, "/v1/link", { key: base64url(randomBytes(32)), upload_secret: randomBytes(32).toString("base64url"), invite: INVITE })).status).toBe(201);
    expect(await db.prepare("SELECT open_links_today, open_link_day FROM totals").first()).toEqual({ open_links_today: OPEN_LINKS_PER_DAY, open_link_day: day });
  }, 180_000);

  it("make one link of one proof, also after that link was deleted, counted once", async () => {
    const env = envWith({ LINK_OPEN: "12x4" });
    await db.prepare("UPDATE totals SET open_links_today = 0, open_link_day = 0").run();
    const body = await openLinkBody(env);
    const made = await post(env, "/v1/link", body);
    expect(made.status).toBe(201);
    const deleted = await worker.fetch(
      new Request(`${RELAY_ORIGIN}/v1/link`, { method: "DELETE", headers: { authorization: `Bearer ${made.body.link_id as string}.${body.upload_secret}` } }),
      env,
      { waitUntil: () => undefined },
    );
    expect(deleted.status).toBe(204);
    for (let i = 0; i < 3; i++) expect(await post(env, "/v1/link", body)).toEqual({ status: 409, body: { error: "challenge_used" } });
    expect(await db.prepare("SELECT open_links_today FROM totals").first()).toEqual({ open_links_today: 1 });
  }, 120_000);

  it.each([5, 10, 20])("make one link of one proof sent %i times at once, counted once: the rest 409, no alert; the next link 201", async (times) => {
    const env = envWith({ LINK_OPEN: "12x4" });
    await db.prepare("UPDATE totals SET open_links_today = 0, open_link_day = 0").run();
    const counts = () => db.prepare("SELECT links, links_today, open_links_today, (SELECT COUNT(*) FROM links) AS rows FROM totals").first<{ links: number; links_today: number; open_links_today: number; rows: number }>();
    const before = (await counts())!;
    const body = await openLinkBody(env);
    const { result, alerts } = await alertsOf(async () => Promise.all(Array.from({ length: times }, () => post(env, "/v1/link", body))));
    expect(result.map((one) => [one.status, one.body.error ?? null]).sort()).toEqual([[201, null], ...Array.from({ length: times - 1 }, () => [409, "challenge_used"])]);
    expect(alerts).toEqual([]);
    // The losers' batches commit (their inserts do nothing), so none of them may count the winner's link again.
    expect(await counts()).toEqual({ links: before.links + 1, links_today: before.links_today + 1, open_links_today: 1, rows: before.rows + 1 });
    expect((await post(env, "/v1/link", await openLinkBody(env))).status).toBe(201);
    expect(await counts()).toEqual({ links: before.links + 2, links_today: before.links_today + 2, open_links_today: 2, rows: before.rows + 2 });
  }, 120_000);

  it("count per UTC day in the store, beside the day's links, on the row the link writes anyway", async () => {
    const store = d1Store(db);
    await db.prepare("UPDATE totals SET open_links_today = 0, open_link_day = 0").run();
    const link = (day: number, open: boolean) =>
      store.createLink({ id: base64url(randomBytes(16)), credentialHash: newToken(), now: day * 86_400_000, decks: false }, { max: 3_000, day, perDay: 300, ...(open ? { openPerDay: 2 } : {}) });
    expect([await link(30_000, true), await link(30_000, true), await link(30_000, true), await link(30_000, false)]).toEqual(["created", "created", "open_today", "created"]);
    // A link stamped the day before that commits after one of the new day counts on neither: the day only moves forward.
    expect([await link(30_001, true), await link(29_999, true)]).toEqual(["created", "created"]);
    expect(await db.prepare("SELECT open_links_today, open_link_day FROM totals").first()).toEqual({ open_links_today: 1, open_link_day: 30_001 });
  });
});
