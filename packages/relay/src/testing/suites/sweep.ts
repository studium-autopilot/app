/**
 * Test support: the weekly sweep (design §3). It deletes an object no row owns once R2 took it over an hour ago, never a file's
 * nor an open claim's; a pass spans runs by its saved cursor, and the next pass starts 7 days after the last began.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { heldBody, inviteSpace, joinSpace, newPathId, putFile, sealedBytes, type Member } from "../fake/client";
import { DAY_MS, MINUTE_MS, type StartWorld, type World } from "./world";

export function sweepSuite(name: string, start: StartWorld): void {
  describe(`the sweep: ${name}`, () => {
    let world: World;
    beforeAll(async () => void (world = await start()), 120_000);
    afterAll(() => world?.dispose?.());

    const pair = async (): Promise<Member> => {
      const first = await inviteSpace(world.fetch, world.origin, world.invite);
      await joinSpace(world.fetch, world.origin, first);
      return first;
    };
    /** Starts the next pass: a week after the last one began. */
    const nextWeek = () => world.advance(7 * DAY_MS);
    const sweepState = async () => (await world.rows<{ sweep_cursor: string | null }>("SELECT sweep_cursor FROM relay_totals"))[0]?.sweep_cursor ?? null;

    it("keeps a fresh orphan, a file and an open claim; an hour later it deletes the orphan only", async () => {
      const member = await pair();
      const filed = newPathId();
      const stored = await putFile(world.fetch, world.origin, member, filed, sealedBytes(1), 29 + 4096);
      expect(stored.status).toBe(200);
      const { version } = (await stored.json()) as { version: number };
      const orphan = `${member.space}/${newPathId()}`;
      await world.plant(orphan, sealedBytes(1));
      // An upload in flight: its claim's row is there and its body already in R2, its confirm on the way.
      const open = newPathId();
      const bytes = sealedBytes(1);
      const held = heldBody(bytes, 10);
      const upload = putFile(world.fetch, world.origin, member, open, held.stream, bytes.length);
      const pending = async () => (await world.rows<{ pending_seq: number }>("SELECT pending_seq FROM relay_file WHERE path = ?1", open))[0]?.pending_seq;
      for (let tries = 0; tries < 100 && !(await pending()); tries++) await new Promise((resolve) => setTimeout(resolve, 20));
      const claim = await pending();
      await world.plant(`${member.space}/${open}/${claim}`, bytes);

      const first = await world.cron(true);
      expect(first.sweep).toMatchObject({ deleted: 0, finished: true });
      world.advance(2 * MINUTE_MS);
      held.release();
      expect((await upload).status).toBe(200);
      world.advance(61 * MINUTE_MS);
      nextWeek();
      const second = await world.cron(true);
      expect(second.sweep).toMatchObject({ deleted: 1, finished: true });
      expect((await world.objects()).filter((key) => key.startsWith(member.space)).sort()).toEqual([`${member.space}/${filed}/${version}`, `${member.space}/${open}/${claim}`].sort());
    });

    it("deletes a version no row holds any more, and keeps the one its file row holds", async () => {
      const member = await pair();
      const pathId = newPathId();
      const first = (await (await putFile(world.fetch, world.origin, member, pathId, sealedBytes(1), 29 + 4096)).json()) as { version: number };
      const second = (await (await putFile(world.fetch, world.origin, member, pathId, sealedBytes(1), 29 + 4096)).json()) as { version: number };
      // The confirm's deletion of the version it replaced didn't run (the Worker died after its answer).
      await world.plant(`${member.space}/${pathId}/${first.version}`, sealedBytes(1));
      world.advance(61 * MINUTE_MS);
      nextWeek();
      await world.cron(true);
      expect((await world.objects()).filter((key) => key.startsWith(`${member.space}/${pathId}/`))).toEqual([`${member.space}/${pathId}/${second.version}`]);
    });

    it("starts a pass at most every 7 days, and carries one across runs by its saved cursor", async () => {
      const member = await pair();
      nextWeek();
      expect((await world.cron(true)).sweep?.pages).toBeGreaterThan(0);
      expect((await world.cron(true)).sweep?.pages).toBe(0);
      const orphans = [1, 2, 3, 4, 5].map(() => `${member.space}/${newPathId()}`);
      for (const key of orphans) await world.plant(key, sealedBytes(1));
      world.advance(2 * 60 * MINUTE_MS);
      nextWeek();
      const total = (await world.objects()).length;
      const runs = [];
      for (let run = 0; run < 20 && (runs.length === 0 || (await sweepState()) !== null); run++) {
        runs.push((await world.cron(false, { sweepPages: 1, sweepPageSize: 2 })).sweep);
      }
      // R2 may say a full last page is truncated and end the pass with an empty one.
      expect(runs.length - Math.ceil(total / 2)).toBeOneOf([0, 1]);
      expect(runs.slice(0, -1).every((report) => report?.finished === false)).toBe(true);
      expect(runs.at(-1)?.finished).toBe(true);
      expect((await world.objects()).filter((key) => orphans.includes(key))).toEqual([]);
    });
  });
}
