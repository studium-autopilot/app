/**
 * A join's attestation (`pairing.ts`): a proof that fails or rejects never fails the join, and the relay unreachable or refusing
 * at the challenge fails it there, without a claim that could only meet the same.
 */
import { describe, expect, it } from "vitest";
import { appAttestCreation, createSpace, type CreationGate } from "./create";
import type { SpaceSecret } from "./http";
import { claimJoin, issueJoin } from "./pairing";
import { clientWorld, fakeAttest, platform, type ClientWorld } from "./testing/clientWorld";

const attested = appAttestCreation(platform, fakeAttest);

async function codeOfNewSpace(world: ClientWorld): Promise<{ member: SpaceSecret; code: string }> {
  const made = await createSpace(world.device(), attested);
  if (made.kind !== "created") throw new Error(`createSpace: ${made.reason}`);
  const issued = await issueJoin(world.device(), made.space, "iPhone");
  if (issued.kind !== "code") throw new Error(`issueJoin: ${issued.reason}`);
  return { member: made.space, code: issued.code };
}

describe("a join's attestation", () => {
  it("joins without one when the proof rejects", async () => {
    const world = await clientWorld();
    const { code } = await codeOfNewSpace(world);
    const rejecting: CreationGate = { kind: "app-attest", prove: () => Promise.reject(new Error("DCAppAttestService failed")) };
    expect((await claimJoin(world.device(), code, rejecting)).kind).toBe("joined");
  });

  it("fails as offline when the challenge gets no answer, and sends no claim", async () => {
    const world = await clientWorld();
    const { code } = await codeOfNewSpace(world);
    world.sent.length = 0;
    expect(await claimJoin(world.device(() => false), code, attested)).toMatchObject({ kind: "failed", reason: "offline" });
    expect(world.sent.map((request) => request.path)).toEqual(["challenge"]);
  });

  it("fails as paused when the relay refuses every request at the challenge, and sends no claim", async () => {
    const world = await clientWorld();
    const { code } = await codeOfNewSpace(world);
    await world.brake(3);
    world.sent.length = 0;
    expect(await claimJoin(world.device(), code, attested)).toMatchObject({ kind: "failed", reason: "paused" });
    expect(world.sent.map((request) => request.path)).toEqual(["challenge"]);
  });
});
