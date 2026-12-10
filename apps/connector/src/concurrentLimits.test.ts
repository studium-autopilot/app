/**
 * Limits under concurrency (third security review, 18.11.2026). The heartbeat's minute and the upload limits were checked on the
 * link as read, then written without a condition: 50 `POST /v1/snapshot/checked` at once wrote 50 rows, and 50 uploads at once
 * were all accepted. Now the statement that writes checks them, as the pairing code's limits already were, and of 50 requests at
 * once one writes. Refreshes were already safe: a refresh writes only while the grant's version is the one whose count it checked.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { d1Store, type D1Database } from "./d1Store";
import { metered } from "./testingAttacks";
import { appCall, CLAUDE, connect, json, linkDevice, testDatabase, testServer, tokenCall, upload, type TestServer } from "./testing";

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

const AT_ONCE = 50;
const atOnce = <T>(send: () => Promise<T>) => Promise.all(Array.from({ length: AT_ONCE }, send));

describe("50 requests at once", () => {
  it("POST /v1/snapshot/checked writes one row", async () => {
    const link = await linkDevice(server);
    const before = meter.totals.written;
    const answers = await atOnce(() => appCall(server, link, "POST", "/v1/snapshot/checked"));
    expect(answers.every((answer) => answer.status === 200)).toBe(true);
    expect(meter.totals.written - before).toBe(1);
  });

  it("PUT /v1/snapshot accepts one and writes one row; the others get 429", async () => {
    const link = await linkDevice(server);
    const before = meter.totals.written;
    const answers = await atOnce(() => upload(server, link));
    expect(answers.filter((answer) => answer.status === 200)).toHaveLength(1);
    expect(answers.filter((answer) => answer.status === 429 && json(answer).error === "rate_limited")).toHaveLength(AT_ONCE - 1);
    expect(meter.totals.written - before).toBe(1);
    expect(await raw.prepare("SELECT uploads_today FROM links WHERE id = ?").bind(link.id).first()).toEqual({ uploads_today: 1 });
  });

  it("PUT /v1/snapshot past the 49th upload of the day accepts one: the day's count holds too", async () => {
    const link = await linkDevice(server);
    await raw.prepare("UPDATE links SET upload_day = '2026-11-16', uploads_today = 49 WHERE id = ?").bind(link.id).run();
    const answers = await atOnce(() => upload(server, link));
    expect(answers.filter((answer) => answer.status === 200)).toHaveLength(1);
    expect(await raw.prepare("SELECT uploads_today FROM links WHERE id = ?").bind(link.id).first()).toEqual({ uploads_today: 50 });
    server.advance(61_000);
    const next = await upload(server, link);
    expect([next.status, json(next)]).toEqual([429, { error: "rate_limited", retry_after: 3600 }]);
  });

  it("POST /token refreshes a grant past its 99th refresh of the day once", async () => {
    const link = await linkDevice(server);
    const { access_token, refresh_token } = await connect(server, link.code);
    const grant = access_token.split(".")[0] as string;
    await raw.prepare("UPDATE grants SET refresh_day = '2026-11-16', refreshes_today = 99 WHERE id = ?").bind(grant).run();
    const before = meter.totals.written;
    const answers = await atOnce(() => tokenCall(server, { grant_type: "refresh_token", refresh_token, client_id: CLAUDE }));
    expect(answers.filter((answer) => answer.status === 200)).toHaveLength(1);
    expect(meter.totals.written - before).toBe(1);
    expect(await raw.prepare("SELECT refreshes_today FROM grants WHERE id = ?").bind(grant).first()).toEqual({ refreshes_today: 100 });
  });
});
