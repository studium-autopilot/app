import { base64url } from "@studium-autopilot/connector/client";
import { describe, expect, it } from "vitest";
import { joinLookup } from "../join";
import { readJoinCode } from "../joinCode";
import { appAttestCreation, createSpace, type CreationGate } from "./create";
import type { ClientDeps, SpaceSecret } from "./http";
import { deleteSpace, listMembers, removeMember } from "./members";
import { claimJoin, issueJoin, sendLabel } from "./pairing";
import { clientWorld, fakeAttest, platform, type ClientWorld } from "./testing/clientWorld";

const attested = appAttestCreation(platform, fakeAttest);

async function created(world: ClientWorld): Promise<SpaceSecret> {
  const made = await createSpace(world.device(), attested);
  if (made.kind !== "created") throw new Error(`createSpace: ${made.reason}`);
  expect(await sendLabel(world.device(), made.space, "iPhone")).toEqual({ kind: "ok" });
  return made.space;
}

describe("a device's steps for its space", () => {
  it("creates a space through App Attest; S never leaves the device and T only goes to space/Authorization", async () => {
    const world = await clientWorld();
    const phone = await created(world);
    const listed = await listMembers(world.device(), phone, null);
    expect(listed.kind === "members" && listed.members.map((one) => [one.label, one.self])).toEqual([["iPhone", true]]);
    const sent = JSON.stringify(world.sent.map((r) => [r.headers, typeof r.body === "string" ? r.body : ""]));
    expect(sent).not.toContain(base64url(phone.key));
    expect(
      world.sent.filter((r) => typeof r.body === "string" && r.body.includes(phone.token)).map((r) => r.path),
    ).toEqual(["space"]);

    const stolen: CreationGate = {
      kind: "app-attest",
      prove: (data, terms) =>
        attested.prove(`${data.slice(0, data.lastIndexOf("\n"))}\n${base64url(new Uint8Array(32).fill(1))}`, terms),
    };
    expect(await createSpace(world.device(), stolen)).toMatchObject({ kind: "failed", reason: "proof" });
  });

  it("pairs a device by code (never sending the code itself), deletes spaces cleanly, and rolls back a broken join", async () => {
    const world = await clientWorld();
    const phone = await created(world);
    const issued = await issueJoin(world.device(), phone, "iPhone");
    if (issued.kind !== "code") throw new Error(issued.reason);
    const pc = world.device();
    const claimed = await claimJoin(pc, issued.code.toLowerCase().replace(/ /g, "-"));
    if (claimed.kind !== "joined") throw new Error(claimed.reason);
    expect(claimed.space.key).toEqual(phone.key);
    await sendLabel(pc, claimed.space, "Windows-PC");
    const sent = JSON.stringify(world.sent.map((r) => [r.headers, r.body]));
    expect(sent).not.toContain(issued.code);
    expect(sent).not.toContain(issued.code.replace(/ /g, ""));

    // Broken join blob: new slot is deleted automatically.
    const other = await created(world);
    const otherIssued = await issueJoin(world.device(), other, "Other");
    const nextIssued = await issueJoin(world.device(), phone, "iPhone");
    if (otherIssued.kind !== "code" || nextIssued.kind !== "code") throw new Error("code");
    const otherRead = readJoinCode(otherIssued.code);
    if (otherRead.kind !== "ok") throw new Error("read");
    const otherLookup = await joinLookup(platform, otherRead.code);
    const deps = world.device();
    const swapping: ClientDeps = {
      platform,
      async http(request) {
        const answer = await deps.http(request);
        if (request.path !== "join/claim" || !answer || answer.status !== 201) return answer;
        const theirs = await deps.http({
          ...request,
          body: JSON.stringify({ ...JSON.parse(String(request.body)), lookup: otherLookup }),
        });
        const blob = theirs ? JSON.parse(new TextDecoder().decode(theirs.body)).blob : "";
        return {
          ...answer,
          body: new TextEncoder().encode(
            JSON.stringify({ ...JSON.parse(new TextDecoder().decode(answer.body)), blob }),
          ),
        };
      },
    };
    expect(await claimJoin(swapping, nextIssued.code)).toMatchObject({ kind: "failed", reason: "broken" });

    expect(await deleteSpace(world.device(), claimed.space)).toEqual({ kind: "done" });
    expect(await deleteSpace(world.device(), other)).toEqual({ kind: "done" });
    const alone = await created(world);
    expect(await removeMember(world.device(), alone, alone.slot)).toEqual({ kind: "done" });
    expect(await world.fake.rows("SELECT id FROM relay_space")).toEqual([]);
  });
});
