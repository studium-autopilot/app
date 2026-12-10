/**
 * The counts per Berlin day (uploads, pairing codes and approvals, refreshes, text packs) only move their day forward: a write that carries the
 * day before, from an isolate whose clock read it just before midnight, neither moves the day back nor resets the new day's count.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { d1Store, type D1Database } from "./d1Store";
import { d1Text } from "./d1Text";
import type { R2BucketLike } from "./r2Text";
import { connect, linkDevice, testDatabase, testServer, upload } from "./testing";

const TODAY = "2026-12-10";
const YESTERDAY = "2026-12-09";

let db: D1Database;
let texts: R2BucketLike;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, texts, dispose } = await testDatabase()));
afterAll(() => dispose());

const columns = (table: string, id: string, count: string, day: string) =>
  db.prepare(`SELECT ${count} AS count, ${day} AS day FROM ${table} WHERE id = ?`).bind(id).first<{ count: number; day: string }>();

describe("a count per Berlin day", () => {
  it("keeps its day and count when a write of the day before comes after the new day's", async () => {
    const server = testServer(db);
    const link = await linkDevice(server);
    await upload(server, link);
    const { access_token } = await connect(server, link.code);
    const grantId = access_token.split(".")[0] as string;
    const store = d1Store(db, texts);
    const text = d1Text(db, texts);
    let now = server.now() + 60_000;
    const limits = (day: string) => ({ day, every: 0, perDay: 100 });
    const write = async (day: string) => {
      now += 1;
      expect(await store.saveSnapshot(link.id, new Uint8Array(1), now, limits(day))).toBe(true);
      expect(await store.putPairing(`lookup-${now}`, { linkId: link.id, key: "k", expiresAt: now + 60_000 }, now, limits(day))).toBe(true);
      expect(await text.claim(link.id, 10, now, limits(day))).toBe(true);
      const grant = await store.grant(grantId);
      expect(grant && (await store.updateTokens(grant, grant.tokens, grant.refreshExpiresAt, now, day))).toBe(true);
    };
    await write(TODAY);
    await write(TODAY);
    await write(YESTERDAY);
    expect(await columns("links", link.id, "uploads_today", "upload_day")).toEqual({ count: 2, day: TODAY });
    expect(await columns("links", link.id, "codes_today", "code_day")).toEqual({ count: 2, day: TODAY });
    expect(await columns("links", link.id, "texts_today", "text_day")).toEqual({ count: 2, day: TODAY });
    expect(await columns("grants", grantId, "refreshes_today", "refresh_day")).toEqual({ count: 2, day: TODAY });
    // The next day counts from one again.
    await write("2026-12-11");
    expect(await columns("links", link.id, "uploads_today", "upload_day")).toEqual({ count: 1, day: "2026-12-11" });
  });

  // An answer to a sign-in counts as a pairing code of its day; it was the one write left that set the day back.
  it("keeps the codes' day and count when an approval of the day before comes after the new day's", async () => {
    const server = testServer(db);
    const link = await linkDevice(server);
    const store = d1Store(db, texts);
    let now = server.now() + 60_000;
    const approve = async (day: string) => {
      now += 1;
      const record = { linkId: link.id, answer: "no" as const, key: null, expiresAt: now + 600_000, nonce: `nonce-${now}` };
      expect(await store.approvals.put(`approval-${now}`, record, now, { day, perDay: 100 })).toBe("stored");
    };
    const before = await columns("links", link.id, "codes_today", "code_day");
    await approve(TODAY);
    await approve(TODAY);
    await approve(YESTERDAY);
    const counted = before?.day === TODAY ? before.count + 2 : 2;
    expect(await columns("links", link.id, "codes_today", "code_day")).toEqual({ count: counted, day: TODAY });
  });
});
