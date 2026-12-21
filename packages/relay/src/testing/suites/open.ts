/** Test support: core open-gate invariants (PoW verification & replay refusal, open caps & attested upgrade, 24 h lone cleanup). */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  challengeOf,
  joinAttestation,
  joinSpace,
  listFiles,
  newPathId,
  newToken,
  openSpace,
  openWork,
  putFile,
  sealedBytes,
  shortWork,
  type Member,
} from "../fake/client";
import { DAY_MS, MINUTE_MS, type StartWorld, type World } from "./world";

const HOUR_MS = 60 * MINUTE_MS;
const ROOMY = { statements: 1_000, rowsWritten: 100_000 };

export function openSuite(name: string, start: StartWorld): void {
  describe(`the open gate: ${name}`, () => {
    let world: World;
    beforeAll(async () => void (world = await start()), 120_000);
    afterAll(() => world?.dispose?.());

    const post = (path: string, body: unknown) =>
      world.fetch(`${world.origin}/v1/sync/${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
    const answer = async (response: Response) => ({
      status: response.status,
      ...((await response.json()) as Record<string, unknown>),
    });
    const classOf = async (member: Member) =>
      (await world.rows<{ class: string }>("SELECT class FROM relay_space WHERE id = ?1", member.space))[0]?.class ??
      null;
    const put = (member: Member, bytes: Uint8Array) =>
      putFile(world.fetch, world.origin, member, newPathId(), bytes, bytes.length);

    it("requires valid PoW once per challenge and refuses short or reused proofs", async () => {
      const { challenge, work } = await challengeOf(world.fetch, world.origin, "open");
      const token = newToken();
      expect(
        await answer(
          await post("space", {
            challenge,
            token,
            proof: { kind: "open", work: await shortWork(challenge, token, work!) },
          }),
        ),
      ).toEqual({ status: 403, error: "proof_refused" });

      const body = { challenge, token, proof: { kind: "open", work: await openWork(challenge, token, work!) } };
      expect((await post("space", body)).status).toBe(201);
      expect(await answer(await post("space", body))).toEqual({ status: 409, error: "challenge_used" });
    }, 120_000);

    it("holds open spaces to 30 PUTs/day until an attested join upgrades them, and deletes 24 h lone open spaces", async () => {
      world.advance(DAY_MS);
      const first = await openSpace(world.fetch, world.origin);
      expect(await classOf(first)).toBe("open");
      const second = await joinSpace(world.fetch, world.origin, first);
      // Forged attestation leaves it open.
      await joinSpace(world.fetch, world.origin, first, async (token) => ({
        ...((await joinAttestation(world.fetch, world.origin, token)) as object),
        proof: { kind: "app-attest", key_id: "AAAA", object: "forged" },
      }));
      expect(await classOf(first)).toBe("open");
      for (let i = 0; i < 30; i++) expect((await put(i % 2 === 0 ? first : second, sealedBytes(1))).status).toBe(200);
      expect(await answer(await put(second, sealedBytes(1)))).toEqual({
        status: 429,
        error: "space_puts",
        max: 30,
        open: true,
      });

      await joinSpace(world.fetch, world.origin, first, true);
      expect(await classOf(first)).toBe("attested");
      expect((await put(first, sealedBytes(1))).status).toBe(200);

      const alone = await openSpace(world.fetch, world.origin);
      world.advance(24 * HOUR_MS + MINUTE_MS);
      await world.cron(false, ROOMY);
      expect((await listFiles(world.fetch, world.origin, alone)).status).toBe(401);
    }, 120_000);
  });
}
