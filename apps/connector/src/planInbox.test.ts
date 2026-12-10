/**
 * The plan inbox on D1 (`d1PlanInbox.ts`), through the real routes: what `update_study_plan` writes, when the app is shown a
 * change, and that every rule holds in the statement that writes. A change of a connection the student hasn't confirmed is never
 * served; Trennen, Alle trennen und löschen, a revoked grant and the janitor take it away; a dump holds no chapter id, module or
 * share. Requests at once: `planInboxRaces.test.ts`.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { HttpResponse, PlanRecord } from "@studium-autopilot/connector";
import { MAX_SEALED_PLAN_BYTES, openPlanChange } from "@studium-autopilot/connector/client";
import { d1PlanInbox } from "./d1PlanInbox";
import { d1Store, type D1Database } from "./d1Store";
import { metered } from "./testingAttacks";
import { appCall, connectedStudent, dumpOf, form, json, platform, request, secondConnection, testDatabase, testServer, toolCall, type TestServer, type TestStudent } from "./testing";
import { outcome, planShown, planStudent, refreshed, tick, writePlan } from "./testingPlan";

let raw: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db: raw, dispose } = await testDatabase()));
afterAll(() => dispose());

let meter: ReturnType<typeof metered>;
let server: TestServer;
beforeEach(() => {
  meter = metered(raw);
  server = testServer(raw, undefined, { store: d1Store(meter.db) });
});

const DAY_MS = 86_400_000;
const student = (fresh = false) => planStudent(server, fresh);
const write = (who: TestStudent, args: Record<string, unknown>) => writePlan(server, who, args);
const shown = (who: TestStudent) => planShown(server, who.link);
const rowsOf = async (linkId: string) => ((await raw.prepare("SELECT COUNT(*) AS n FROM plan_inbox WHERE link_id = ?").bind(linkId).first()) as { n: number }).n;

async function rowsWritten<T>(send: () => Promise<T>): Promise<{ rows: number; result: T }> {
  const before = meter.totals.written;
  const result = await send();
  return { rows: meter.totals.written - before, result };
}

describe("a change written", () => {
  it("is listed once the connection is acknowledged, and opens with K into the change the agent was told", async () => {
    const one = await student();
    const written = await write(one, { module: "S100", understood: "3.2, 1", share: 60 });
    expect(written.value).toMatchObject({ status: "queued", understood: ["3/3.2", "1"], waiting: 1 });
    const [listed] = (await shown(one)) ?? [];
    expect(listed).toEqual({ id: expect.any(String), connection: one.grant, sent: server.now(), expires: server.now() + 7 * DAY_MS });
    const got = await appCall(server, one.link, "GET", `/v1/plan/${listed!.id}`);
    expect(got.status).toBe(200);
    const body = json(got) as { id: string; connection: string; sent: number; expires: number; sealed: string };
    expect({ ...body, sealed: "" }).toEqual({ ...listed, sealed: "" });
    const opened = await openPlanChange(platform, one.link.key, one.link.id, listed!.id, new Uint8Array(Buffer.from(body.sealed, "base64url")));
    expect(opened.kind === "ok" && opened.change).toEqual({ v: 1, module: "S100", semester: "WS 2026/27", understood: ["3/3.2", "1"], share: 60 });
    // Upload and heartbeat answers name it too.
    server.advance(61_000);
    expect(json(await appCall(server, one.link, "POST", "/v1/snapshot/checked")).plan).toEqual([listed]);
  });

  it("of a new connection isn't served until the student acknowledges it", async () => {
    const one = await student(true);
    expect(outcome(await write(one, tick(0)))).toBe("queued");
    const id = ((await raw.prepare("SELECT id FROM plan_inbox WHERE link_id = ?").bind(one.link.id).first()) as { id: string }).id;
    expect(await shown(one)).toEqual([]);
    expect((await appCall(server, one.link, "GET", `/v1/plan/${id}`)).status).toBe(404);
    expect((await appCall(server, one.link, "POST", `/v1/link/grant/${one.grant}/acknowledge`)).status).toBe(204);
    expect((await shown(one))?.map((entry) => entry.id)).toEqual([id]);
    expect((await appCall(server, one.link, "GET", `/v1/plan/${id}`)).status).toBe(200);
  });

  it("writes 4 rows; the same change again writes 0 and answers unchanged; one the tool refuses writes 0", async () => {
    const one = await student();
    const first = await rowsWritten(() => write(one, tick(0)));
    expect([outcome(first.result), first.rows]).toEqual(["queued", 4]);
    const again = await rowsWritten(() => write(one, tick(0)));
    expect([outcome(again.result), again.rows]).toEqual(["unchanged", 0]);
    const unknown = await rowsWritten(() => write(one, { module: "S100", understood: "99" }));
    expect([outcome(unknown.result), unknown.rows]).toEqual(["unknown_chapter", 0]);
  });

  it("lists up to five, oldest first, from every acknowledged connection; the sixth answers changes_waiting and writes nothing", async () => {
    const one = await student();
    const two = await secondConnection(server, one);
    const sent: string[] = [];
    for (let i = 0; i < 5; i++) {
      expect(outcome(await write(i % 2 ? two : one, tick(i)))).toBe("queued");
      sent.push(((await shown(one)) ?? []).at(-1)!.id);
      server.advance(1_000);
    }
    expect((await shown(one))?.map((entry) => entry.id)).toEqual(sent);
    expect((await shown(one))?.map((entry) => entry.connection)).toEqual([one.grant, two.grant, one.grant, two.grant, one.grant]);
    const sixth = await rowsWritten(() => write(two, tick(5)));
    expect([outcome(sixth.result), sixth.rows]).toEqual(["changes_waiting", 0]);
  });

  it("goes once the app applied it: DELETE 204 and 1 row, then 404, and a place is free again", async () => {
    const one = await student();
    for (let i = 0; i < 5; i++) await write(one, tick(i));
    const [oldest] = (await shown(one)) ?? [];
    const removed = await rowsWritten(() => appCall(server, one.link, "DELETE", `/v1/plan/${oldest!.id}`));
    expect([removed.result.status, removed.rows]).toEqual([204, 1]);
    expect((await appCall(server, one.link, "DELETE", `/v1/plan/${oldest!.id}`)).status).toBe(404);
    expect((await appCall(server, one.link, "GET", `/v1/plan/${oldest!.id}`)).status).toBe(404);
    expect(outcome(await write(one, tick(5)))).toBe("queued");
  });

  it("is never served to another link, whose credential finds nothing under its id", async () => {
    const one = await student();
    const other = await student();
    await write(one, tick(0));
    const [listed] = (await shown(one)) ?? [];
    expect((await appCall(server, other.link, "GET", `/v1/plan/${listed!.id}`)).status).toBe(404);
    expect((await appCall(server, other.link, "DELETE", `/v1/plan/${listed!.id}`)).status).toBe(404);
    expect(await shown(other)).toEqual([]);
    expect(await shown(one)).toEqual([listed]);
  });

  it("isn't offered to a link whose app didn't announce it: no tool, no listing, its routes 404", async () => {
    const decksOnly = await connectedStudent(server);
    const tools = (json(await server.connector.fetch(request({ method: "POST", path: "/mcp", headers: { authorization: `Bearer ${decksOnly.access}`, "content-type": "application/json", "mcp-protocol-version": "2025-06-18" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) }))).result as { tools: { name: string }[] }).tools;
    expect(tools.map((tool) => tool.name)).not.toContain("update_study_plan");
    const called = json(await toolCall(server, decksOnly.access, "update_study_plan", tick(0))).result as { content: { text: string }[] };
    expect(called.content[0]?.text).toContain('There is no tool \\"update_study_plan\\"');
    expect(json(await appCall(server, decksOnly.link, "GET", "/v1/link")).plan).toBeUndefined();
    expect((await appCall(server, decksOnly.link, "GET", "/v1/plan/AAAAAAAAAAAAAAAAAAAAAA")).status).toBe(404);
    expect(await raw.prepare("SELECT plan FROM links WHERE id = ?").bind(decksOnly.link.id).first()).toEqual({ plan: 0 });
  });
});

describe("the day's writes", () => {
  it("the 51st write of a Berlin day answers rate_limited until midnight and writes nothing; the next day the link writes again", async () => {
    const one = await student();
    for (let i = 0; i < 50; i++) {
      expect(outcome(await write(one, tick(i))), `write ${i + 1}`).toBe("queued");
      const [entry] = (await shown(one)) ?? [];
      await appCall(server, one.link, "DELETE", `/v1/plan/${entry!.id}`);
    }
    const fiftyFirst = await rowsWritten(() => write(one, tick(50)));
    expect([outcome(fiftyFirst.result), fiftyFirst.rows]).toEqual(["rate_limited", 0]);
    // Monday 14:02 in Berlin: 9 h 58 min to midnight.
    expect(fiftyFirst.result.error?.retry_after).toBe(9 * 3600 + 58 * 60);
    server.advance(DAY_MS);
    expect(outcome(await write(await refreshed(server, one), tick(51)))).toBe("queued");
  }, 120_000);
});

describe("deleting", () => {
  const revoke = (token: string): Promise<HttpResponse> =>
    server.connector.fetch(request({ method: "POST", path: "/revoke", headers: { "content-type": "application/x-www-form-urlencoded" }, body: form({ token }) }));

  it("Trennen deletes the connection's waiting changes with it, 1 row each, and leaves another connection's", async () => {
    const one = await student();
    const two = await secondConnection(server, one);
    for (let i = 0; i < 3; i++) await write(one, tick(i));
    await write(two, tick(3));
    const ended = await rowsWritten(() => appCall(server, one.link, "DELETE", `/v1/link/grant/${one.grant}`));
    expect([ended.result.status, ended.rows]).toEqual([204, 1 + 3]);
    expect((await shown(one))?.map((entry) => entry.connection)).toEqual([two.grant]);
    expect(await rowsOf(one.link.id)).toBe(1);
  });

  it("Alle trennen und löschen deletes them with the link, 1 row each", async () => {
    const one = await student();
    for (let i = 0; i < 5; i++) await write(one, tick(i));
    const deleted = await rowsWritten(() => appCall(server, one.link, "DELETE", "/v1/link"));
    // The pending code `planStudent` used is spent, so: the grant, the link and its count, and the five changes.
    expect([deleted.result.status, deleted.rows]).toEqual([204, 3 + 5]);
    expect(await rowsOf(one.link.id)).toBe(0);
  });

  it("a revoked acknowledged grant takes its changes; a revoked new one leaves them unseen until its tombstone is acknowledged", async () => {
    const seen = await student();
    await write(seen, tick(0));
    expect((await revoke(seen.refresh)).status).toBe(200);
    expect(await rowsOf(seen.link.id)).toBe(0);

    const fresh = await student(true);
    await write(fresh, tick(0));
    expect((await revoke(fresh.refresh)).status).toBe(200);
    expect(await shown(fresh)).toEqual([]);
    expect(await rowsOf(fresh.link.id)).toBe(1);
    expect((await appCall(server, fresh.link, "POST", `/v1/link/grant/${fresh.grant}/acknowledge`)).status).toBe(204);
    expect(await rowsOf(fresh.link.id)).toBe(0);
  });

  it("a change is no longer served 7 days after it was sent; the daily janitor deletes it when no write came", async () => {
    const one = await student();
    await write(one, tick(0));
    const [listed] = (await shown(one)) ?? [];
    server.advance(7 * DAY_MS - 1);
    expect(await shown(one)).toHaveLength(1);
    server.advance(1);
    expect(await shown(one)).toEqual([]);
    expect((await appCall(server, one.link, "GET", `/v1/plan/${listed!.id}`)).status).toBe(404);
    expect(await rowsOf(one.link.id)).toBe(1);
    expect((await server.connector.sweep()).planChanges).toBeGreaterThanOrEqual(1);
    expect(await rowsOf(one.link.id)).toBe(0);
  });

  it("the link's next write deletes its changes that ran out, before the janitor runs, and goes in beside them", async () => {
    const one = await student();
    for (let i = 0; i < 5; i++) await write(one, tick(i));
    server.advance(7 * DAY_MS);
    const later = await refreshed(server, one);
    const next = await rowsWritten(() => write(later, tick(5)));
    // The five that ran out, 1 row each, and the change queued, 4.
    expect([outcome(next.result), next.rows]).toEqual(["queued", 5 + 4]);
    expect(await rowsOf(one.link.id)).toBe(1);
  });
});

describe("the statement that writes", () => {
  // The store, asked directly as a request would that read the state before another wrote: each rule holds on its own.
  const change = (who: TestStudent, id: string, now: number, bytes = 64): PlanRecord => ({ id, linkId: who.link.id, grantId: who.grant, sentAt: now, expiresAt: now + 7 * DAY_MS, sealed: new Uint8Array(bytes).fill(1) });
  const rules = (now: number, day = "2026-11-16") => ({ now, day, perDay: 50, maxEntries: 5, maxBytes: MAX_SEALED_PLAN_BYTES });

  it("refuses the day's 51st write, and counts only a write that went in", async () => {
    const plans = d1PlanInbox(raw);
    const one = await student();
    const now = server.now();
    await raw.prepare("UPDATE links SET plan_day = '2026-11-16', plan_changes_today = 50 WHERE id = ?").bind(one.link.id).run();
    expect(await plans.put(change(one, "plan-51st", now), rules(now))).toBe(false);
    expect(await raw.prepare("SELECT plan_changes_today FROM links WHERE id = ?").bind(one.link.id).first()).toEqual({ plan_changes_today: 50 });
    expect(await plans.put(change(one, "plan-next-day", now), rules(now, "2026-11-17"))).toBe(true);
    expect(await raw.prepare("SELECT plan_day, plan_changes_today FROM links WHERE id = ?").bind(one.link.id).first()).toEqual({ plan_day: "2026-11-17", plan_changes_today: 1 });
  });

  it("refuses a sixth waiting change; one that ran out counts nowhere", async () => {
    const plans = d1PlanInbox(raw);
    const one = await student();
    const now = server.now();
    expect(await plans.put(change(one, "plan-old", now - 8 * DAY_MS), rules(now - 8 * DAY_MS))).toBe(true);
    for (let i = 0; i < 5; i++) expect(await plans.put(change(one, `plan-${i}`, now), rules(now))).toBe(true);
    expect(await plans.put(change(one, "plan-6th", now), rules(now))).toBe(false);
    expect(await plans.state(one.link.id, one.grant, "2026-11-16", now)).toMatchObject({ waiting: 5, bytes: 5 * 64, sentToday: 6 });
  });

  it(`caps the sealed bytes, not their base64: two changes of half the ${MAX_SEALED_PLAN_BYTES} fill it, one byte more is refused`, async () => {
    const plans = d1PlanInbox(raw);
    const one = await student();
    const now = server.now();
    const half = MAX_SEALED_PLAN_BYTES / 2;
    expect(await plans.put(change(one, "plan-a", now, half), rules(now))).toBe(true);
    // As base64 the two would take 2,048 characters: a store summing those refuses the second.
    expect(await plans.put(change(one, "plan-b", now, half), rules(now))).toBe(true);
    expect(await plans.put(change(one, "plan-c", now, 1), rules(now))).toBe(false);
    expect(await plans.state(one.link.id, one.grant, "2026-11-16", now)).toMatchObject({ waiting: 2, bytes: MAX_SEALED_PLAN_BYTES });
    await plans.remove("plan-a", one.link.id);
    expect(await plans.put(change(one, "plan-c", now, half), rules(now))).toBe(true);
    expect(await plans.put(change(one, "plan-d", now, half + 1), rules(now))).toBe(false);
  });

  it("refuses a grant that ended, and a grant of another link", async () => {
    const plans = d1PlanInbox(raw);
    const one = await student();
    const other = await student();
    const now = server.now();
    await raw.prepare("UPDATE grants SET ended_at = ? WHERE id = ?").bind(now, one.grant).run();
    expect(await plans.put(change(one, "plan-ended", now), rules(now))).toBe(false);
    expect(await plans.put({ ...change(other, "plan-other", now), linkId: one.link.id }, rules(now))).toBe(false);
    await raw.prepare("UPDATE grants SET ended_at = NULL WHERE id = ?").bind(one.grant).run();
    expect(await plans.put(change(one, "plan-live", now), rules(now))).toBe(true);
    expect(await raw.prepare("SELECT id FROM plan_inbox WHERE link_id = ?").bind(one.link.id).all()).toMatchObject({ results: [{ id: "plan-live" }] });
  });

  // No route leaves a grant both acknowledged and ended (ending an acknowledged grant deletes it), so the rule is checked on a row
  // made so: `PlanInboxStore.listed` serves only grants that haven't ended.
  it("serves nothing of a grant that ended, even one the student had acknowledged", async () => {
    const plans = d1PlanInbox(raw);
    const one = await student();
    const now = server.now();
    expect(await plans.put(change(one, "plan-ended-later", now), rules(now))).toBe(true);
    expect((await plans.listed(one.link.id, now)).map((entry) => entry.id)).toEqual(["plan-ended-later"]);
    await raw.prepare("UPDATE grants SET ended_at = ? WHERE id = ?").bind(now, one.grant).run();
    expect(await plans.listed(one.link.id, now)).toEqual([]);
    expect(await plans.served("plan-ended-later", one.link.id, now)).toBeNull();
  });

  it("gives a write's state: this grant's newest change with its blob, the link's count and sealed bytes, the day's writes", async () => {
    const plans = d1PlanInbox(raw);
    const one = await student();
    const two = await secondConnection(server, one);
    const now = server.now();
    await plans.put(change(one, "plan-first", now, 100), rules(now));
    await plans.put(change(one, "plan-second", now, 200), rules(now));
    await plans.put(change(two, "plan-theirs", now - 1, 300), rules(now));
    const state = await plans.state(one.link.id, one.grant, "2026-11-16", now);
    expect(state).toEqual({ own: { id: "plan-second", grantId: one.grant, sentAt: now, expiresAt: now + 7 * DAY_MS, sealed: new Uint8Array(200).fill(1) }, waiting: 3, bytes: 600, sentToday: 3, grantLive: true });
    expect(await plans.state(one.link.id, one.grant, "2026-11-17", now + 7 * DAY_MS)).toEqual({ own: null, waiting: 0, bytes: 0, sentToday: 0, grantLive: true });
    expect(await plans.state("no-such-link", one.grant, "2026-11-16", now)).toBeNull();
  });
});

describe("a resend", () => {
  it("is told only against this connection's own newest change: another's identical one leaves this write queued", async () => {
    const one = await student();
    const two = await secondConnection(server, one);
    expect(outcome(await write(one, tick(0)))).toBe("queued");
    expect(outcome(await write(two, tick(0)))).toBe("queued");
    expect(outcome(await write(two, tick(0)))).toBe("unchanged");
    expect((await shown(one))?.map((entry) => entry.connection)).toEqual([one.grant, two.grant]);
  });
});

describe("a dump of D1", () => {
  it("holds no chapter id, module, semester or share of a change: only the sealed blob and its length", async () => {
    const one = await student();
    await write(one, { module: "B180", understood: "k7f3/p2x9, r2d5", not_understood: "t9w1", share: 80 });
    const row = (await raw.prepare("SELECT change, sealed_bytes FROM plan_inbox WHERE link_id = ?").bind(one.link.id).first()) as { change: string; sealed_bytes: number };
    expect(Buffer.from(row.change, "base64").length).toBe(row.sealed_bytes);
    const dump = await dumpOf(raw, ["plan_inbox", "links"]);
    // The payload's own JSON, long enough that the noise of decoding and inflating sealed bytes never forms it by chance (four
    // letters such as the module's code did, in about one run of four).
    for (const marker of ['"module":"B180"', '"semester":"WS 2026/27"', '"k7f3/p2x9"', '"notUnderstood":["t9w1"]', '"share":80']) expect(dump).not.toContain(marker);
  });
});
