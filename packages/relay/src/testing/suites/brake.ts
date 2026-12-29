/** Test support: core brake invariants (step routing with retry-after, self-stop at day budget, unauth flood isolation). */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { toDayNumber, type IsoDate } from "@studium-autopilot/core";
import { BRAKE_READ_MS, BUDGETS } from "../../server";
import { inviteSpace, listFiles, newPathId, putFile, sealedBytes, type Member } from "../fake/client";
import { DAY_MS, type StartWorld, type World } from "./world";

const json = { "content-type": "application/json" };

export function brakeSuite(name: string, start: StartWorld, _options: { countsRows: boolean }): void {
  describe(`the brake: ${name}`, () => {
    let world: World;
    beforeAll(async () => void (world = await start()), 120_000);
    afterAll(() => world?.dispose?.());

    const url = (path: string) => `${world.origin}/v1/sync/${path}`;
    const post = (path: string, body: unknown) =>
      world.fetch(url(path), { method: "POST", headers: json, body: JSON.stringify(body) });
    const put = (member: Member) => putFile(world.fetch, world.origin, member, newPathId(), sealedBytes(1), 29 + 4096);
    const day = async () => {
      await world.settled();
      await world.flush();
      return (
        await world.rows<{ day: string; requests: number; unauthenticated: number }>(
          "SELECT day, requests, unauthenticated FROM relay_day ORDER BY day DESC LIMIT 1",
        )
      )[0]!;
    };
    const setBrake = async (step: number) => {
      const until = (toDayNumber((await day()).day as IsoDate) + 1) * DAY_MS;
      await world.rows(
        "UPDATE relay_brake SET step = ?1, until = ?2, reasons = 'test' WHERE id = 1",
        step,
        step === 0 ? 0 : until,
      );
      world.advance(BRAKE_READ_MS);
    };

    it("refuses step-scoped routes with retry-after (step 1 new devices, step 2 writes, step 3 all)", async () => {
      const member = await inviteSpace(world.fetch, world.origin, world.invite);
      const check = async (res: Response, status: number, error?: string) => {
        expect(res.status).toBe(status);
        if (error) {
          expect(((await res.json()) as { error?: string }).error).toBe(error);
          expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
        }
      };
      await setBrake(2);
      await check(await put(member), 503, "relay_paused");
      const send = (method: string, path: string) =>
        world.fetch(url(path), { method, headers: { ...json, authorization: member.authorization }, body: "{}" });
      // Every route that writes for a device, but its leaving.
      await check(await send("PUT", "label"), 503, "relay_paused");
      await check(await send("POST", "join"), 503, "relay_paused");
      await check(await send("DELETE", `devices/${newPathId()}`), 404);
      await check(await listFiles(world.fetch, world.origin, member), 200);
      await setBrake(3);
      await check(await listFiles(world.fetch, world.origin, member), 503, "relay_paused");
      await check(await world.fetch(url("nothing")), 503);
      world.advance(DAY_MS);
      await setBrake(0);
    });

    it("stops at its day request budget across isolates and isolates unauthenticated floods", async () => {
      await setBrake(0);
      world.advance(DAY_MS);
      const member = await inviteSpace(world.fetch, world.origin, world.invite);
      const etag = (await listFiles(world.fetch, world.origin, member)).headers.get("etag") ?? "";
      const before = await day();
      await world.rows(
        "UPDATE relay_day SET requests = ?1, unauthenticated = ?2 WHERE day = ?3",
        BUDGETS.requests - 5,
        BUDGETS.unauthenticated - 2,
        before.day,
      );
      world.advance(BRAKE_READ_MS);
      // Unauthenticated flood past sub-budget refuses challenge but leaves devices syncing.
      for (let i = 0; i < 2; i++) expect((await post("challenge", { kind: "invite" })).status).toBe(200);
      expect((await post("challenge", { kind: "invite" })).status).toBe(503);
      expect((await listFiles(world.fetch, world.origin, member, etag)).status).toBe(304);
      // Remaining day request budget triggers step 3 across isolates.
      for (let i = 0; i < 4; i++) await listFiles(world.fetch, world.origin, member, etag);
      expect((await listFiles(world.fetch, world.origin, member, etag)).status).toBe(503);
      await world.settled();
      expect(
        (await world.isolate().fetch(url("files"), { headers: { authorization: member.authorization } })).status,
      ).toBe(503);
      world.advance(DAY_MS);
      expect((await listFiles(world.fetch, world.origin, member, etag)).status).toBe(304);
    });
  });
}
