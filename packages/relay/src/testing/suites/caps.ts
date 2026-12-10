/**
 * Test support: the per-device and per-space caps of design §3, each at its edge and under a race: 40 PUTs a device and 100 a
 * space a Berlin day, 1 MB for a lone space (taken `state.json` first, then the newest months), 8 MB and only growth refused,
 * 8 devices and 20 joins a day, 50 creations a UTC day. A refusal names its cap and, for a day's cap, when to try again.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { inviteSpace, joinSpace, newPathId, newToken, putFile, sealedBytes, type Member } from "../fake/client";
import { DAY_MS, type StartWorld, type World } from "./world";

export function capSuite(name: string, start: StartWorld): void {
  describe(`the caps: ${name}`, () => {
    let world: World;
    beforeAll(async () => void (world = await start()), 120_000);
    afterAll(() => world?.dispose?.());

    const space = () => inviteSpace(world.fetch, world.origin, world.invite);
    const join = (member: Member) => joinSpace(world.fetch, world.origin, member);
    const put = (member: Member, pathId: string, bytes: Uint8Array) => putFile(world.fetch, world.origin, member, pathId, bytes, bytes.length);
    const answer = async (response: Response) => ({ status: response.status, ...((await response.json()) as Record<string, unknown>) });
    const putMany = async (member: Member, count: number) => {
      for (let i = 0; i < count; i++) expect((await put(member, newPathId(), sealedBytes(1))).status).toBe(200);
    };

    it("takes 40 PUTs from a device a Berlin day, of three at once at 39 one; the next day again", async () => {
      const member = await space();
      await join(member);
      await putMany(member, 39);
      const racing = await Promise.all([1, 2, 3].map(() => put(member, newPathId(), sealedBytes(1))));
      expect(racing.map((response) => response.status).sort()).toEqual([200, 429, 429]);
      const refused = await put(member, newPathId(), sealedBytes(1));
      expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(0);
      expect(await answer(refused)).toEqual({ status: 429, error: "device_puts", max: 40 });
      world.advance(DAY_MS);
      expect((await put(member, newPathId(), sealedBytes(1))).status).toBe(200);
    }, 120_000);

    it("takes 100 PUTs from a space a Berlin day, whichever devices send them", async () => {
      const first = await space();
      const second = await join(first);
      const third = await join(first);
      await putMany(first, 40);
      await putMany(second, 40);
      await putMany(third, 20);
      expect(await answer(await put(third, newPathId(), sealedBytes(1)))).toEqual({ status: 429, error: "space_puts", max: 100 });
    }, 120_000);

    it("keeps a lone space to 1 MB, state.json first, then the newest months; a second device lets the rest up", async () => {
      const member = await space();
      const files = [newPathId(), newPathId(), newPathId(), newPathId(), newPathId()];
      const [state, ...months] = files as [string, ...string[]];
      expect((await put(member, state, sealedBytes(75))).status).toBe(200);
      for (const month of months.slice(0, 3)) expect((await put(member, month, sealedBytes(50))).status).toBe(200);
      expect(await answer(await put(member, months[3] as string, sealedBytes(50)))).toEqual({ status: 507, error: "space_full", lone: true, max: 1_000_000 });
      await join(member);
      expect((await put(member, months[3] as string, sealedBytes(50))).status).toBe(200);
      const [row] = await world.rows<{ bytes: number; files: number }>("SELECT bytes, files FROM relay_space WHERE id = ?1", member.space);
      expect(row).toEqual({ bytes: 75 * 4096 + 4 * 50 * 4096 + 5 * 29, files: 5 });
    });

    it("refuses only growth past 8 MB: a file rewritten no larger still goes up", async () => {
      const member = await space();
      await join(member);
      const big = [newPathId(), newPathId()];
      for (const pathId of big) expect((await put(member, pathId, sealedBytes(976))).status).toBe(200);
      // 2 × 3,997,725 bytes booked; 8,221 more would pass 8 MB.
      expect(await answer(await put(member, newPathId(), sealedBytes(2)))).toEqual({ status: 507, error: "space_full", lone: false, max: 8_000_000 });
      expect((await put(member, big[0] as string, sealedBytes(976))).status).toBe(200);
      expect((await put(member, big[1] as string, sealedBytes(900))).status).toBe(200);
      expect((await put(member, newPathId(), sealedBytes(70))).status).toBe(200);
    }, 120_000);

    it("lets 8 devices in, opens 20 joins a day, and takes each join once", async () => {
      const first = await space();
      for (let i = 0; i < 7; i++) await join(first);
      const lookup = newToken();
      const open = await world.fetch(`${world.origin}/v1/sync/join`, { method: "POST", headers: { authorization: first.authorization }, body: JSON.stringify({ lookup, blob: newToken() }) });
      expect(await answer(open)).toEqual({ status: 409, error: "devices_full", max: 8 });

      const other = await space();
      const claims: string[] = [];
      for (let i = 0; i < 20; i++) {
        const code = newToken();
        const opened = await world.fetch(`${world.origin}/v1/sync/join`, { method: "POST", headers: { authorization: other.authorization }, body: JSON.stringify({ lookup: code, blob: newToken() }) });
        expect(opened.status).toBe(201);
        if (i === 19) claims.push(code);
      }
      const extra = await world.fetch(`${world.origin}/v1/sync/join`, { method: "POST", headers: { authorization: other.authorization }, body: JSON.stringify({ lookup: newToken(), blob: newToken() }) });
      expect(await answer(extra)).toEqual({ status: 429, error: "joins_today", max: 20 });
      const claim = () => world.fetch(`${world.origin}/v1/sync/join/claim`, { method: "POST", body: JSON.stringify({ lookup: claims[0], token: newToken() }) });
      const both = await Promise.all([claim(), claim()]);
      expect(both.map((response) => response.status).sort()).toEqual([201, 404]);
    }, 120_000);

    it("creates 50 spaces a UTC day, of three at once at 49 one; one it refuses leaves no device and counts no creation", async () => {
      world.advance(DAY_MS);
      await space();
      await world.rows("UPDATE relay_day SET creations = 49 WHERE day = (SELECT max(day) FROM relay_day)");
      const devices = async () => (await world.rows<{ n: number }>("SELECT count(*) AS n FROM relay_device"))[0]?.n ?? 0;
      const before = await devices();
      const racing = await Promise.allSettled([space(), space(), space()]);
      expect(racing.map((one) => one.status).sort()).toEqual(["fulfilled", "rejected", "rejected"]);
      expect(await devices()).toBe(before + 1);
      expect(await world.rows("SELECT creations FROM relay_day WHERE day = (SELECT max(day) FROM relay_day)")).toEqual([{ creations: 50 }]);
      // The day's creations used up stop new devices until 00:00 UTC: the next tests start the next day.
      world.advance(DAY_MS);
    }, 120_000);
  });
}
