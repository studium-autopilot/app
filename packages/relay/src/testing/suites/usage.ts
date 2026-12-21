/** Test support: core per-device request counter invariant (400 req/day across isolates; other devices unaffected). */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { DEVICE_BUDGETS, type Usage } from "../../server";
import { inviteSpace, joinSpace, listFiles } from "../fake/client";
import { DAY_MS, type StartWorld, type World } from "./world";

export function usageSuite(
  name: string,
  start: StartWorld,
  _options: { countsRows: boolean; usage?: (world: World) => Usage },
): void {
  describe(`the counters: ${name}`, () => {
    let world: World;
    beforeAll(async () => void (world = await start()), 120_000);
    afterAll(() => world?.dispose?.());

    it("answers a device 429 past 400 requests/day across isolates while other devices go on, and resets next day", async () => {
      world.advance(DAY_MS);
      const first = await inviteSpace(world.fetch, world.origin, world.invite);
      const second = await joinSpace(world.fetch, world.origin, first);
      let served = 1; // joinSpace already sent PUT label
      let refused: Response | null = null;
      while (refused === null) {
        const res = await listFiles(world.fetch, world.origin, second);
        if (res.status === 429) refused = res;
        else served++;
      }
      expect(served).toBe(DEVICE_BUDGETS.requests);
      expect(await refused.json()).toEqual({ error: "device_requests", max: DEVICE_BUDGETS.requests });
      expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(0);
      expect(
        (
          await world
            .isolate()
            .fetch(`${world.origin}/v1/sync/files`, { headers: { authorization: second.authorization } })
        ).status,
      ).toBe(429);
      expect((await listFiles(world.fetch, world.origin, first)).status).toBe(200);
      world.advance(DAY_MS);
      expect((await listFiles(world.fetch, world.origin, second)).status).toBe(200);
    }, 120_000);
  });
}
