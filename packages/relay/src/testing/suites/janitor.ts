/** Test support: core janitor & deletion invariants (expired joins, abandoned claims, space deletion empties R2, lone/inactive cleanup). */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  heldBody,
  inviteSpace,
  joinSpace,
  listFiles,
  newPathId,
  newSealedName,
  newToken,
  putFile,
  sealedBytes,
  type Member,
} from "../fake/client";
import { DAY_MS, MINUTE_MS, type StartWorld, type World } from "./world";

const ROOMY = { statements: 1_000, rowsWritten: 100_000 };

export function janitorSuite(name: string, start: StartWorld): void {
  describe(`the janitor and deletion: ${name}`, () => {
    let world: World;
    beforeAll(async () => void (world = await start()), 120_000);
    afterAll(() => world?.dispose?.());

    const space = () => inviteSpace(world.fetch, world.origin, world.invite);
    const join = (member: Member) => joinSpace(world.fetch, world.origin, member);
    const put = (member: Member, pathId: string, bytes: Uint8Array) =>
      putFile(world.fetch, world.origin, member, pathId, bytes, bytes.length);
    const keysOf = async (member: Member) =>
      (await world.objects()).filter((key) => key.startsWith(`${member.space}/`));
    const removed = async (member: Member) => (await listFiles(world.fetch, world.origin, member)).status === 401;

    it("clears expired joins and abandoned claims while keeping live ones", async () => {
      const post = (path: string, body: object, authorization?: string) =>
        world.fetch(`${world.origin}/v1/sync/${path}`, {
          method: "POST",
          headers: { "content-type": "application/json", ...(authorization ? { authorization } : {}) },
          body: JSON.stringify(body),
        });
      const expired = await space();
      const code = newToken();
      expect((await post("join", { lookup: code, blob: newSealedName() }, expired.authorization)).status).toBe(201);

      const holder = await space();
      await join(holder);
      const pathId = newPathId();
      const held = heldBody(sealedBytes(2), 10);
      const upload = putFile(world.fetch, world.origin, holder, pathId, held.stream, 29 + 2 * 4096).catch(() => null);
      for (
        let i = 0;
        i < 100 && (await world.rows("SELECT 1 FROM relay_file WHERE path = ?1", pathId)).length === 0;
        i++
      )
        await new Promise((r) => setTimeout(r, 20));

      world.advance(11 * MINUTE_MS);
      const report = (await world.cron(false, ROOMY)).janitor;
      expect(report.joins).toBeGreaterThanOrEqual(1);
      expect(report.released).toBe(1);
      expect((await post("join/claim", { lookup: code, token: newToken() })).status).toBe(404);
      expect(await world.rows("SELECT * FROM relay_file WHERE path = ?1", pathId)).toEqual([]);
      held.fail();
      await upload;
    });

    it("deletes a space whose last device left while the space's own deletion failed, at the next run", async () => {
      const [stranded, stands] = [await space(), await space()];
      await world.rows("DELETE FROM relay_device WHERE space = ?1", stranded.space);
      await world.rows("UPDATE relay_space SET devices = 0 WHERE id = ?1", stranded.space);
      expect((await world.cron(false, ROOMY)).janitor).toMatchObject({ lone: 1, open: 0 });
      expect(await world.rows("SELECT id FROM relay_space WHERE id = ?1", stranded.space)).toEqual([]);
      expect(await removed(stands)).toBe(false);
    });

    it("deletes a space with all its R2 objects (never another space's), plus 7-day lone spaces and 90-day unseen devices", async () => {
      const keep = await space();
      await join(keep);
      await put(keep, newPathId(), sealedBytes(1));

      const doomed = await space();
      await put(doomed, newPathId(), sealedBytes(1));
      expect(
        (
          await world.fetch(`${world.origin}/v1/sync/space`, {
            method: "DELETE",
            headers: { authorization: doomed.authorization },
          })
        ).status,
      ).toBe(204);
      expect([await keysOf(doomed), await keysOf(keep)]).toEqual([[], [expect.stringContaining(keep.space)]]);

      const lone = await space();
      await put(lone, newPathId(), sealedBytes(1));
      world.advance(8 * DAY_MS);
      await world.cron(true, ROOMY);
      expect([await removed(lone), await keysOf(lone), await removed(keep)]).toEqual([true, [], false]);

      world.advance(91 * DAY_MS);
      await world.cron(true, ROOMY);
      expect([await removed(keep), await keysOf(keep)]).toEqual([true, []]);
    });
  });
}
