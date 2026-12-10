/**
 * Test support: the janitor and deletion (design §3). A join whose 10 minutes passed is cleared, a live one kept, also with the
 * day's rows written used up and at the brake's step 3; abandoned claims
 * go by their rows' guard, so a newer claim survives; an existing file keeps the larger booking; devices unseen for 90 days and
 * spaces alone for 7 days go with their objects, in every run, hourly too; deleting a space empties R2 of it; and the janitor
 * stops at its budget, says so while work is left, and goes on at its next run.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { heldBody, inviteSpace, joinSpace, listFiles, newPathId, newSealedName, newToken, putFile, sealedBytes, type Member } from "../fake/client";
import { DAY_MS, MINUTE_MS, type StartWorld, type World } from "./world";

/** Room for every space earlier tests left, which the daily runs here clean up too. */
const ROOMY = { statements: 1_000, rowsWritten: 100_000 };

export function janitorSuite(name: string, start: StartWorld): void {
  describe(`the janitor and deletion: ${name}`, () => {
    let world: World;
    beforeAll(async () => void (world = await start()), 120_000);
    afterAll(() => world?.dispose?.());

    const space = () => inviteSpace(world.fetch, world.origin, world.invite);
    const join = (member: Member) => joinSpace(world.fetch, world.origin, member);
    const put = (member: Member, pathId: string, bytes: Uint8Array) => putFile(world.fetch, world.origin, member, pathId, bytes, bytes.length);
    const keysOf = async (member: Member) => (await world.objects()).filter((key) => key.startsWith(`${member.space}/`));
    const spaceRow = async (member: Member) => (await world.rows<{ files: number; bytes: number }>("SELECT files, bytes FROM relay_space WHERE id = ?1", member.space))[0];
    const fileRow = async (member: Member, pathId: string) =>
      (await world.rows<Record<string, number | null>>("SELECT version, size, booked, pending_seq FROM relay_file WHERE space = ?1 AND path = ?2", member.space, pathId))[0];
    /** An upload held open once it claimed: until the row holds a claim other than the one it held before. */
    const hold = async (member: Member, pathId: string, blocks: number) => {
      const before = (await fileRow(member, pathId))?.pending_seq ?? null;
      const held = heldBody(sealedBytes(blocks), 10);
      const upload = putFile(world.fetch, world.origin, member, pathId, held.stream, 29 + blocks * 4096).catch(() => null);
      for (let tries = 0; tries < 200; tries++) {
        const claim = (await fileRow(member, pathId))?.pending_seq ?? null;
        if (claim !== null && claim !== before) return { held, upload };
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      throw new Error("the upload never claimed");
    };
    const removed = async (member: Member) => (await listFiles(world.fetch, world.origin, member)).status === 401;

    it("clears a join whose 10 minutes passed and keeps a live one; a claim after the clearing finds nothing", async () => {
      const post = (path: string, body: object, authorization?: string) =>
        world.fetch(`${world.origin}/v1/sync/${path}`, { method: "POST", headers: { "content-type": "application/json", ...(authorization ? { authorization } : {}) }, body: JSON.stringify(body) });
      const joinRow = async (member: Member) =>
        (await world.rows<Record<string, unknown>>("SELECT join_lookup, join_blob, join_until FROM relay_space WHERE id = ?1", member.space))[0];
      const ran = await space();
      const ranOut = newToken();
      expect((await post("join", { lookup: ranOut, blob: newSealedName() }, ran.authorization)).status).toBe(201);
      world.advance(11 * MINUTE_MS);
      const live = await space();
      const open = newToken();
      expect((await post("join", { lookup: open, blob: newSealedName() }, live.authorization)).status).toBe(201);
      expect((await world.cron(false)).janitor.joins).toBe(1);
      expect(await joinRow(ran)).toEqual({ join_lookup: null, join_blob: null, join_until: null });
      expect((await joinRow(live))?.join_blob).not.toBeNull();
      expect((await post("join/claim", { lookup: ranOut, token: newToken() })).status).toBe(404);
      expect((await post("join/claim", { lookup: open, token: newToken() })).status).toBe(201);
    });

    it("clears joins whose 10 minutes passed also with the day's rows written used up and at the brake's step 3", async () => {
      const post = (path: string, body: object, authorization: string) =>
        world.fetch(`${world.origin}/v1/sync/${path}`, { method: "POST", headers: { "content-type": "application/json", authorization }, body: JSON.stringify(body) });
      const joinBlob = async (member: Member) => (await world.rows<{ join_blob: string | null }>("SELECT join_blob FROM relay_space WHERE id = ?1", member.space))[0]?.join_blob;
      const dry = await space();
      expect((await post("join", { lookup: newToken(), blob: newSealedName() }, dry.authorization)).status).toBe(201);
      world.advance(11 * MINUTE_MS);
      expect((await world.cron(false, { rowsWritten: 0 })).janitor.joins).toBe(1);
      expect(await joinBlob(dry)).toBeNull();

      const off = await space();
      expect((await post("join", { lookup: newToken(), blob: newSealedName() }, off.authorization)).status).toBe(201);
      // Off until 5 minutes after the code ran out (its deadline is the relay's clock plus 10 minutes); an isolate reads the brake
      // row again after a minute.
      await world.rows("UPDATE relay_brake SET step = 3, until = (SELECT join_until FROM relay_space WHERE id = ?1) + ?2, reasons = 'test' WHERE id = 1", off.space, 5 * MINUTE_MS);
      world.advance(11 * MINUTE_MS);
      try {
        await expect(world.cron(false)).rejects.toThrow("off");
        expect(await joinBlob(off)).toBeNull();
      } finally {
        // Past the brake's end, so this isolate takes the row again and the tests after this one run with the relay on.
        world.advance(5 * MINUTE_MS);
        await world.rows("UPDATE relay_brake SET step = 0, until = 0, reasons = '' WHERE id = 1");
      }
    });

    it("releases a first claim abandoned for 10 minutes: its row goes, and the space's count and bytes with it", async () => {
      const member = await space();
      await join(member);
      const pathId = newPathId();
      const { held, upload } = await hold(member, pathId, 3);
      world.advance(9 * MINUTE_MS);
      expect((await world.cron(false)).janitor.released).toBe(0);
      world.advance(2 * MINUTE_MS);
      expect((await world.cron(false)).janitor.released).toBe(1);
      expect([await fileRow(member, pathId), await spaceRow(member)]).toEqual([undefined, { files: 0, bytes: 0 }]);
      held.fail();
      await upload;
    });

    it("keeps an existing file's row, old version and the larger booking when its claim is abandoned", async () => {
      const member = await space();
      await join(member);
      const pathId = newPathId();
      const { version } = (await (await put(member, pathId, sealedBytes(1))).json()) as { version: number };
      const { held, upload } = await hold(member, pathId, 5);
      world.advance(11 * MINUTE_MS);
      expect((await world.cron(false)).janitor.released).toBe(1);
      expect(await fileRow(member, pathId)).toEqual({ version, size: 29 + 4096, booked: 29 + 5 * 4096, pending_seq: null });
      expect(await spaceRow(member)).toEqual({ files: 1, bytes: 29 + 5 * 4096 });
      expect(await keysOf(member)).toEqual([`${member.space}/${pathId}/${version}`]);
      held.fail();
      await upload;
      // The next upload's confirm books exactly its size again.
      expect((await put(member, pathId, sealedBytes(2))).status).toBe(200);
      expect(await spaceRow(member)).toEqual({ files: 1, bytes: 29 + 2 * 4096 });
    });

    it("never takes a newer claim: a takeover after the deadline survives the janitor's next run", async () => {
      const member = await space();
      const other = await join(member);
      const pathId = newPathId();
      const stale = await hold(member, pathId, 1);
      world.advance(6 * MINUTE_MS + 1);
      const fresh = await hold(other, pathId, 2);
      world.advance(4 * MINUTE_MS + 1);
      expect((await world.cron(false)).janitor.released).toBe(0);
      const row = await fileRow(member, pathId);
      expect(row?.pending_seq).not.toBeNull();
      fresh.held.release();
      const done = await fresh.upload;
      expect(done?.status).toBe(200);
      const { version } = (await done?.json()) as { version: number };
      stale.held.fail();
      await stale.upload;
      await world.settled();
      expect(await keysOf(member)).toEqual([`${member.space}/${pathId}/${version}`]);
    });

    it("deletes a space with every object R2 holds for it, and no other space's", async () => {
      const keep = await space();
      await put(keep, newPathId(), sealedBytes(1));
      const member = await space();
      const second = await join(member);
      for (let i = 0; i < 3; i++) await put(second, newPathId(), sealedBytes(1));
      expect(await keysOf(member)).toHaveLength(3);
      expect((await world.fetch(`${world.origin}/v1/sync/space`, { method: "DELETE", headers: { authorization: member.authorization } })).status).toBe(204);
      expect([await keysOf(member), await keysOf(keep)]).toEqual([[], [expect.stringContaining(keep.space)]]);
      expect(await world.rows("SELECT * FROM relay_device WHERE space = ?1", member.space)).toEqual([]);
    });

    it("removes a device unseen for 90 days; the last one takes its space and objects with it", async () => {
      const member = await space();
      const quiet = await join(member);
      await put(quiet, newPathId(), sealedBytes(1));
      for (let i = 0; i < 4; i++) {
        world.advance(25 * DAY_MS);
        await listFiles(world.fetch, world.origin, member);
        await world.cron(true, ROOMY);
      }
      expect([await removed(quiet), await removed(member)]).toEqual([true, false]);
      world.advance(91 * DAY_MS);
      await world.cron(true, ROOMY);
      expect([await removed(member), await keysOf(member)]).toEqual([true, []]);
    });

    it("deletes a space alone for 7 days, counting from the day a removal left it alone", async () => {
      const lone = await space();
      await put(lone, newPathId(), sealedBytes(1));
      const pair = await space();
      const second = await join(pair);
      world.advance(5 * DAY_MS);
      expect((await world.fetch(`${world.origin}/v1/sync/devices/${second.slot}`, { method: "DELETE", headers: { authorization: pair.authorization } })).status).toBe(204);
      world.advance(3 * DAY_MS);
      await world.cron(true, ROOMY);
      expect([await removed(lone), await keysOf(lone), await removed(pair)]).toEqual([true, [], false]);
      world.advance(5 * DAY_MS);
      await world.cron(true, ROOMY);
      expect(await removed(pair)).toBe(true);
    });

    it("stops at its budget and goes on at its next run", async () => {
      const members = [];
      for (let i = 0; i < 3; i++) {
        const member = await space();
        await join(member);
        members.push({ member, ...(await hold(member, newPathId(), 1)) });
      }
      world.advance(11 * MINUTE_MS);
      // Room for one release (a step is budgeted at 8 statements), after the expired joins' statement and the one that found the
      // claims. The sweep still runs:
      // the tally counts it beside a janitor at its most, so only rows written running out holds it back.
      const first = await world.cron(false, { statements: 10 });
      expect([first.janitor.released, first.janitor.stopped, first.sweep === null]).toEqual([1, true, false]);
      const dry = await world.cron(false, { rowsWritten: 0 });
      expect([dry.janitor.released, dry.janitor.stopped, dry.sweep]).toEqual([0, true, null]);
      const second = await world.cron(false);
      expect([second.janitor.released, second.janitor.stopped]).toEqual([2, false]);
      for (const { held, upload } of members) {
        held.fail();
        await upload;
      }
    });

    it("reports that it stopped while abandoned claims are left past its budget, and releases them at its next run", async () => {
      const members = [];
      for (let i = 0; i < 4; i++) {
        const member = await space();
        await join(member);
        members.push({ member, ...(await hold(member, newPathId(), 1)) });
      }
      world.advance(11 * MINUTE_MS);
      // The production Worker's budget: the expired joins, the select, then three releases of 5; a fourth would pass 21.
      const first = await world.cron(false, { statements: 21 });
      expect([first.janitor.released, first.janitor.stopped]).toEqual([3, true]);
      expect((await world.cron(false, { statements: 21 })).janitor.released).toBe(1);
      for (const { held, upload } of members) {
        held.fail();
        await upload;
      }
    });

    it("deletes in the hourly runs too, three lone spaces a run's budget: spaces that end alone on one day wait hours, not days", async () => {
      const lone = [await space(), await space(), await space(), await space()];
      world.advance(8 * DAY_MS);
      // The production Worker's budget (`RELAY_CRON_BUDGET`): the expired joins and three selects, then a lone space's deletion of 5
      // while 5 statements are left: 4, 9, 14, 19.
      const first = await world.cron(false, { statements: 21 });
      expect([first.janitor.lone, first.janitor.stopped]).toEqual([3, true]);
      const second = await world.cron(false, { statements: 21 });
      expect([second.janitor.lone, second.janitor.stopped]).toEqual([1, false]);
      for (const member of lone) expect(await removed(member)).toBe(true);
    });
  });
}
