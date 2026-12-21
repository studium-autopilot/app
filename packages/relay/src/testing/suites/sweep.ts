/** Test support: core weekly sweep invariant (keeps live files & fresh orphans; deletes orphans past 1 h). */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { inviteSpace, joinSpace, newPathId, putFile, sealedBytes } from "../fake/client";
import { DAY_MS, MINUTE_MS, type StartWorld, type World } from "./world";

export function sweepSuite(name: string, start: StartWorld): void {
  describe(`the sweep: ${name}`, () => {
    let world: World;
    beforeAll(async () => void (world = await start()), 120_000);
    afterAll(() => world?.dispose?.());

    it("keeps a live file and a fresh orphan, then deletes the orphan after an hour", async () => {
      const member = await inviteSpace(world.fetch, world.origin, world.invite);
      await joinSpace(world.fetch, world.origin, member);
      const filed = newPathId();
      const { version } = (await (
        await putFile(world.fetch, world.origin, member, filed, sealedBytes(1), 29 + 4096)
      ).json()) as { version: number };
      const orphan = `${member.space}/${newPathId()}`;
      await world.plant(orphan, sealedBytes(1));

      expect((await world.cron(true)).sweep).toMatchObject({ deleted: 0, finished: true });
      world.advance(7 * DAY_MS + 61 * MINUTE_MS);
      expect((await world.cron(true)).sweep).toMatchObject({ deleted: 1, finished: true });
      expect((await world.objects()).filter((key) => key.startsWith(member.space))).toEqual([
        `${member.space}/${filed}/${version}`,
      ]);
    });
  });
}
