/** Test support: core D1-claim-before-R2 invariants (hidden until confirm, failed/refused uploads leave R2 clean, version replacement). */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  heldBody,
  inviteSpace,
  joinSpace,
  listing,
  newPathId,
  putFile,
  sealedBytes,
  type Member,
} from "../fake/client";
import { type StartWorld, type World } from "./world";

export function claimSuite(name: string, start: StartWorld): void {
  describe(`claim → R2 → confirm: ${name}`, () => {
    let world: World;
    beforeAll(async () => void (world = await start()), 120_000);
    afterAll(() => world?.dispose?.());

    const pair = async (): Promise<[Member, Member]> => {
      const first = await inviteSpace(world.fetch, world.origin, world.invite);
      return [first, await joinSpace(world.fetch, world.origin, first)];
    };
    const put = (member: Member, pathId: string, bytes: Uint8Array) =>
      putFile(world.fetch, world.origin, member, pathId, bytes, bytes.length);
    const keysOf = async (member: Member) =>
      (await world.objects()).filter((key) => key.startsWith(`${member.space}/`));
    const claimed = async (member: Member, pathId: string) => {
      for (let tries = 0; tries < 200; tries++) {
        const [row] = await world.rows<{ pending_seq: number | null }>(
          "SELECT pending_seq FROM relay_file WHERE space = ?1 AND path = ?2",
          member.space,
          pathId,
        );
        if (row?.pending_seq) return;
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      throw new Error("the upload never claimed");
    };

    it("hides an unconfirmed claim, leaves R2 untouched on refused or failed PUT, and cleans up replaced versions", async () => {
      const [member, other] = await pair();
      // Refused PUT writes nothing to R2.
      expect(
        (await putFile(world.fetch, world.origin, member, newPathId(), sealedBytes(1), 29 + 4096, "not-a-sealed-name"))
          .status,
      ).toBe(400);
      expect(await keysOf(member)).toEqual([]);

      // Mid-upload disconnect releases claim and leaves R2 & D1 clean.
      const pathId = newPathId();
      const failing = heldBody(sealedBytes(1), 10);
      const aborted = putFile(world.fetch, world.origin, member, pathId, failing.stream, 29 + 4096).catch(() => null);
      await claimed(member, pathId);
      expect((await listing(world.fetch, world.origin, other)).body.files).toEqual([]);
      failing.fail();
      await aborted;
      await world.settled();
      expect([
        await keysOf(member),
        await world.rows("SELECT * FROM relay_file WHERE space = ?1", member.space),
      ]).toEqual([[], []]);

      // Unconfirmed newer object in R2 is never served; confirming next version deletes the old object.
      const old = sealedBytes(1);
      const { version } = (await (await put(member, pathId, old)).json()) as { version: number };
      await world.plant(`${member.space}/${pathId}/${version + 1}`, sealedBytes(2));
      const got = await world.fetch(`${world.origin}/v1/sync/files/${pathId}`, {
        headers: { authorization: other.authorization },
      });
      expect([got.headers.get("etag"), new Uint8Array(await got.arrayBuffer())]).toEqual([`"${version}"`, old]);
      const fresh = sealedBytes(2);
      const next = (await (await put(member, pathId, fresh)).json()) as { version: number };
      await world.settled();
      expect((await keysOf(member)).filter((key) => key.endsWith(`/${version}`))).toEqual([]);
      const after = await world.fetch(`${world.origin}/v1/sync/files/${pathId}`, {
        headers: { authorization: other.authorization },
      });
      expect([after.headers.get("etag"), new Uint8Array(await after.arrayBuffer())]).toEqual([
        `"${next.version}"`,
        fresh,
      ]);
    });
  });
}
