/**
 * Test support: the relay's counters (design §3a, layer 1). Each device is held to 400 requests and 20,000 D1 rows read a UTC day,
 * by every isolate once one refused it. An isolate adds its counts to the day row only in its flushes (every 200 requests or 5
 * minutes), and a device's go into its row only with its PUT's claim, its last-seen day or its cap; an isolate evicted with a
 * batch unflushed leaves the day row low by that batch, never above the truth. Every row D1 wrote is counted.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BRAKE_READ_MS, DEVICE_BUDGETS, FLUSH_EVERY, type Usage } from "../../server";
import { inviteSpace, joinSpace, listFiles, newPathId, putFile, sealedBytes, type Member } from "../fake/client";
import { DAY_MS, type StartWorld, type World } from "./world";

export function usageSuite(name: string, start: StartWorld, options: { countsRows: boolean; usage?: (world: World) => Usage }): void {
  describe(`the counters: ${name}`, () => {
    let world: World;
    beforeAll(async () => void (world = await start()), 120_000);
    afterAll(() => world?.dispose?.());

    const put = (member: Member, pathId = newPathId()) => putFile(world.fetch, world.origin, member, pathId, sealedBytes(1), 29 + 4096);
    const pair = async () => {
      const first = await inviteSpace(world.fetch, world.origin, world.invite);
      return { first, second: await joinSpace(world.fetch, world.origin, first) };
    };
    async function dayRow() {
      const [row] = await world.rows<{ day: string; requests: number; rows_read: number; rows_written: number }>("SELECT day, requests, rows_read, rows_written FROM relay_day ORDER BY day DESC LIMIT 1");
      if (!row) throw new Error("no day row");
      return row;
    }
    const flushed = async () => {
      await world.settled();
      await world.flush();
      return dayRow();
    };
    const deviceRow = async (member: Member) =>
      (await world.rows<{ use_day: string | null; requests: number; rows_read: number }>("SELECT use_day, requests, rows_read FROM relay_device WHERE space = ?1 AND slot = ?2", member.space, member.slot))[0];

    it("answers a device 429 past 400 requests a UTC day, in every isolate, and its other devices go on", async () => {
      world.advance(DAY_MS);
      const { first, second } = await pair();
      // `second` has sent its label: one request of its day.
      let served = 1;
      let refused: Response | null = null;
      while (refused === null) {
        const response = await listFiles(world.fetch, world.origin, second);
        if (response.status === 429) refused = response;
        else served++;
      }
      expect(served).toBe(DEVICE_BUDGETS.requests);
      expect(await refused.json()).toEqual({ error: "device_requests", max: DEVICE_BUDGETS.requests });
      expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(0);
      // Its count went into its row once, so an isolate that never saw it refuses it too.
      expect((await world.isolate().fetch(`${world.origin}/v1/sync/files`, { headers: { authorization: second.authorization } })).status).toBe(429);
      expect((await listFiles(world.fetch, world.origin, first)).status).toBe(200);
      world.advance(DAY_MS);
      expect((await listFiles(world.fetch, world.origin, second)).status).toBe(200);
    }, 120_000);

    it.skipIf(!options.countsRows)("answers a device 429 past 20,000 D1 rows read a UTC day", async () => {
      world.advance(DAY_MS);
      const { first, second } = await pair();
      for (let i = 0; i < 5; i++) expect((await put(first)).status).toBe(200);
      const { day } = await flushed();
      await world.rows("UPDATE relay_device SET use_day = ?1, requests = 0, rows_read = ?2 WHERE space = ?3 AND slot = ?4", day, DEVICE_BUDGETS.rowsRead - 30, second.space, second.slot);
      let served = 0;
      let refused: Response | null = null;
      while (refused === null && served < 50) {
        const response = await listFiles(world.fetch, world.origin, second);
        if (response.status === 429) refused = response;
        else served++;
      }
      expect(served).toBeGreaterThan(0);
      expect(served).toBeLessThan(10);
      expect(await refused?.json()).toEqual({ error: "device_rows_read", max: DEVICE_BUDGETS.rowsRead });
      expect((await deviceRow(second))?.rows_read).toBeGreaterThanOrEqual(DEVICE_BUDGETS.rowsRead);
      expect((await listFiles(world.fetch, world.origin, first)).status).toBe(200);
    }, 120_000);

    it("writes no counter row between flushes: the day row every 200 requests or 5 minutes, a device's only with its claim", async () => {
      world.advance(DAY_MS);
      const { first, second } = await pair();
      const etag = (await listFiles(world.fetch, world.origin, second)).headers.get("etag") ?? "";
      const before = await flushed();
      const device = await deviceRow(second);
      for (let i = 0; i < FLUSH_EVERY.requests - 1; i++) expect((await listFiles(world.fetch, world.origin, second, etag)).status).toBe(304);
      await world.settled();
      expect(await dayRow()).toEqual(before);
      expect(await deviceRow(second)).toEqual(device);
      // The 200th request since the flush flushes, and the totals come back to the isolate.
      expect((await listFiles(world.fetch, world.origin, second, etag)).status).toBe(304);
      await world.settled();
      expect((await dayRow()).requests).toBe(before.requests + FLUSH_EVERY.requests);
      // A PUT's claim takes the device's counts: its requests since its row last took them (its label, its first list, the 200
      // lists), the PUT included.
      expect((await put(second)).status).toBe(200);
      expect((await deviceRow(second))?.requests).toBe((device?.requests ?? 0) + 2 + FLUSH_EVERY.requests + 1);
      // Five minutes on, the next request flushes what the isolate holds.
      await listFiles(world.fetch, world.origin, first);
      const held = await dayRow();
      world.advance(FLUSH_EVERY.ms);
      await listFiles(world.fetch, world.origin, first);
      await world.settled();
      expect((await dayRow()).requests).toBe(held.requests + 3);
    }, 120_000);

    it("keeps the day row within its bound when isolates are evicted mid-batch: never above the truth, low by their batches", async () => {
      world.advance(DAY_MS);
      const { second } = await pair();
      const before = await flushed();
      const list = (isolate: { fetch: World["fetch"] }) => isolate.fetch(`${world.origin}/v1/sync/files`, { headers: { authorization: second.authorization } });
      // A: 150 requests, never flushed, then evicted. B: 250, of which its flush at 200 took 200, then evicted. C: 120, flushed.
      const [a, b, c] = [world.isolate(), world.isolate(), world.isolate()];
      for (let i = 0; i < 150; i++) await list(a);
      for (let i = 0; i < 250; i++) await list(b);
      for (let i = 0; i < 120; i++) await list(c);
      await world.settled();
      await c.flush();
      const counted = (await dayRow()).requests - before.requests;
      const sent = 150 + 250 + 120;
      expect(counted).toBe(sent - 150 - 50);
      expect(counted).toBeLessThanOrEqual(sent);
      expect(sent - counted).toBeLessThanOrEqual(2 * (FLUSH_EVERY.requests - 1));
    }, 120_000);

    it.skipIf(!options.countsRows || !options.usage)("counts every row D1 wrote, the counters' own included", async () => {
      world.advance(DAY_MS);
      const { first, second } = await pair();
      await flushed();
      // The next flush writes the day row as this one did, so the two flushes' own rows cancel out.
      await flushed();
      const usage = options.usage?.(world) as Usage;
      const before = { row: await dayRow(), written: usage.rowsWritten, read: usage.rowsRead };
      for (let i = 0; i < 3; i++) expect((await put(first)).status).toBe(200);
      await listFiles(world.fetch, world.origin, second);
      await joinSpace(world.fetch, world.origin, first);
      world.advance(BRAKE_READ_MS);
      await listFiles(world.fetch, world.origin, second);
      const after = await flushed();
      expect(after.rows_written - before.row.rows_written).toBe(usage.rowsWritten - before.written);
      expect(after.rows_read - before.row.rows_read).toBe(usage.rowsRead - before.read);
    }, 120_000);
  });
}
