/** Test support: core per-device and per-space caps (storage 1 MB lone / 8 MB paired, daily PUT limit). */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { inviteSpace, joinSpace, newPathId, putFile, sealedBytes, type Member } from "../fake/client";
import { LIMITS } from "../../server";
import { DAY_MS, type StartWorld, type World } from "./world";

export function capSuite(name: string, start: StartWorld): void {
  describe(`the caps: ${name}`, () => {
    let world: World;
    beforeAll(async () => void (world = await start()), 120_000);
    afterAll(() => world?.dispose?.());

    const space = () => inviteSpace(world.fetch, world.origin, world.invite);
    const join = (member: Member) => joinSpace(world.fetch, world.origin, member);
    const put = (member: Member, pathId: string, bytes: Uint8Array) =>
      putFile(world.fetch, world.origin, member, pathId, bytes, bytes.length);
    const answer = async (response: Response) => ({
      status: response.status,
      ...((await response.json()) as Record<string, unknown>),
    });

    it("enforces 1 MB lone-space cap and 8 MB paired growth cap (rewrites no larger still succeed)", async () => {
      const member = await space();
      const first = newPathId();
      expect((await put(member, first, sealedBytes(200))).status).toBe(200);
      expect(await answer(await put(member, newPathId(), sealedBytes(50)))).toEqual({
        status: 507,
        error: "space_full",
        lone: true,
        max: 1_000_000,
      });
      await join(member);
      const big = [newPathId(), newPathId()];
      expect((await put(member, first, sealedBytes(1))).status).toBe(200);
      for (const id of big) expect((await put(member, id, sealedBytes(975))).status).toBe(200);
      expect(await answer(await put(member, newPathId(), sealedBytes(5)))).toEqual({
        status: 507,
        error: "space_full",
        lone: false,
        max: 8_000_000,
      });
      expect((await put(member, big[0]!, sealedBytes(975))).status).toBe(200);
    }, 120_000);

    it("enforces the PUTs a device has per Berlin day and resets the next day", async () => {
      const member = await space();
      await join(member);
      for (let i = 0; i < LIMITS.devicePuts; i++)
        expect((await put(member, newPathId(), sealedBytes(1))).status).toBe(200);
      const refused = await put(member, newPathId(), sealedBytes(1));
      expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(0);
      expect(await answer(refused)).toEqual({ status: 429, error: "device_puts", max: LIMITS.devicePuts });
      world.advance(DAY_MS);
      expect((await put(member, newPathId(), sealedBytes(1))).status).toBe(200);
    }, 120_000);
  });
}
