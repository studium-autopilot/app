import { base64url } from "@studium-autopilot/connector/client";
import { describe, expect, it } from "vitest";
import { joinLookup } from "../join";
import { readJoinCode } from "../joinCode";
import { TIMES } from "../server";
import { appAttestCreation, createSpace, type CreationGate } from "./create";
import type { ClientDeps, SpaceSecret } from "./http";
import { deleteSpace, listMembers, removeMember } from "./members";
import { claimJoin, issueJoin, sendLabel } from "./pairing";
import { clientWorld, fakeAttest, inviteCreation, platform, type ClientWorld } from "./testing/clientWorld";

const attested = appAttestCreation(platform, fakeAttest);

async function created(world: ClientWorld, deps = world.device(), gate: CreationGate = attested): Promise<SpaceSecret> {
  const made = await createSpace(deps, gate);
  if (made.kind !== "created") throw new Error(`createSpace: ${made.reason}`);
  expect(await sendLabel(deps, made.space, "iPhone")).toEqual({ kind: "ok" });
  return made.space;
}

async function code(world: ClientWorld, member: SpaceSecret, label = "iPhone"): Promise<string> {
  const issued = await issueJoin(world.device(), member, label);
  if (issued.kind !== "code") throw new Error(`issueJoin: ${issued.reason}`);
  return issued.code;
}

async function joined(world: ClientWorld, member: SpaceSecret, label = "iPad"): Promise<SpaceSecret> {
  const deps = world.device();
  const claimed = await claimJoin(deps, await code(world, member));
  if (claimed.kind !== "joined") throw new Error(`claimJoin: ${claimed.reason}`);
  expect(await sendLabel(deps, claimed.space, label)).toEqual({ kind: "ok" });
  return claimed.space;
}

const labels = async (deps: ClientDeps, member: SpaceSecret) => {
  const listed = await listMembers(deps, member, null);
  return listed.kind === "members" ? listed.members.map((one) => [one.label, one.self]) : listed;
};

describe("a device's steps for its space", () => {
  it("sets up a space through App Attest over the challenge and T, and S never leaves the device", async () => {
    const world = await clientWorld();
    const phone = await created(world);
    expect(phone.key).toHaveLength(32);
    expect(await labels(world.device(), phone)).toEqual([["iPhone", true]]);
    expect(world.sent.map((request) => `${request.method} ${request.path}`)).toEqual(["POST challenge", "POST space", "PUT label", "GET files"]);
    const sent = JSON.stringify(world.sent.map((request) => [request.headers, typeof request.body === "string" ? request.body : ""]));
    expect(sent).not.toContain(base64url(phone.key));
    // T only in the space request (the server keeps its hash) and the Authorization headers.
    expect(world.sent.filter((request) => typeof request.body === "string" && request.body.includes(phone.token)).map((request) => request.path)).toEqual(["space"]);
  });

  it("a proof over another token is refused, and so is a device that can't attest", async () => {
    const world = await clientWorld();
    // The client data's last line is the hash of T: another token's in its place.
    const stolen: CreationGate = { kind: "app-attest", prove: (data, terms) => attested.prove(`${data.slice(0, data.lastIndexOf("\n"))}\n${base64url(new Uint8Array(32).fill(1))}`, terms) };
    expect(await createSpace(world.device(), stolen)).toMatchObject({ kind: "failed", reason: "proof" });
    const none = appAttestCreation(platform, async () => ({ kind: "unsupported" }));
    expect(await createSpace(world.device(), none)).toMatchObject({ kind: "failed", reason: "gate-unsupported" });
    const apple = appAttestCreation(platform, async () => ({ kind: "unavailable" }));
    expect(await createSpace(world.device(), apple)).toMatchObject({ kind: "failed", reason: "gate-failed" });
    expect(await createSpace(world.device(() => false), attested)).toEqual({ kind: "failed", reason: "offline", answer: null });
  });

  it("issues a code valid 10 minutes; a new device claims it, and each side names the other", async () => {
    const world = await clientWorld();
    const phone = await created(world);
    const issued = await issueJoin(world.device(), phone, "iPhone");
    expect(issued).toMatchObject({ kind: "code", expiresAt: world.fake.now() + TIMES.joinMs });
    expect(issued.kind === "code" && issued.code).toMatch(/^[0-9A-Z]{5} [0-9A-Z]{5} [0-9A-Z]{5} [0-9A-Z]{5}$/);
    const typed = issued.kind === "code" ? issued.code.toLowerCase().replace(/ /g, "-") : "";
    const pc = world.device();
    const claimed = await claimJoin(pc, typed);
    expect(claimed).toMatchObject({ kind: "joined", by: "iPhone", space: { space: phone.space } });
    if (claimed.kind !== "joined") return;
    expect(claimed.space.key).toEqual(phone.key);
    await sendLabel(pc, claimed.space, "Windows-PC");
    expect(await labels(world.device(), phone)).toEqual([["iPhone", true], ["Windows-PC", false]]);
    // Each device's list starts with itself.
    expect(await labels(world.device(), claimed.space)).toEqual([["Windows-PC", true], ["iPhone", false]]);
    // The code itself reached the server in no form: only its lookup.
    const sent = JSON.stringify(world.sent.map((request) => [request.headers, request.body]));
    for (const form of [issued.kind === "code" ? issued.code : "", typed, typed.replace(/-/g, "").toUpperCase()]) expect(sent).not.toContain(form);
  });

  it("an expired, used, mistyped or replaced code finds no join, and text that isn't a code sends nothing", async () => {
    const world = await clientWorld();
    const phone = await created(world);
    const used = await code(world, phone);
    expect((await claimJoin(world.device(), used)).kind).toBe("joined");
    expect(await claimJoin(world.device(), used)).toMatchObject({ kind: "failed", reason: "no-join" });
    const expired = await code(world, phone);
    world.fake.advance(TIMES.joinMs + 1);
    expect(await claimJoin(world.device(), expired)).toMatchObject({ kind: "failed", reason: "no-join" });
    // "Neuer Code" replaces the open one: the old one no longer works.
    const first = await code(world, phone);
    const second = await code(world, phone);
    expect(await claimJoin(world.device(), first)).toMatchObject({ kind: "failed", reason: "no-join" });
    expect(await claimJoin(world.device(), `${second.slice(0, -1)}${second.endsWith("0") ? "1" : "0"}`)).toMatchObject({ kind: "failed", reason: "no-join" });
    expect((await claimJoin(world.device(), second)).kind).toBe("joined");
    const before = world.sent.length;
    expect(await claimJoin(world.device(), "K7Q2M 9XH4T 3RW8B ZP6NU")).toEqual({ kind: "failed", reason: "code", answer: null });
    expect(await claimJoin(world.device(), "zu kurz")).toEqual({ kind: "failed", reason: "code", answer: null });
    expect(world.sent.length).toBe(before);
  });

  it("a code of a space deleted meanwhile finds no join; a removed device can't give a code", async () => {
    const world = await clientWorld();
    const phone = await created(world);
    const pad = await joined(world, phone);
    const waiting = await code(world, phone);
    expect(await removeMember(world.device(), phone, pad.slot)).toEqual({ kind: "done" });
    expect(await issueJoin(world.device(), pad, "iPad")).toMatchObject({ kind: "failed", reason: "removed" });
    expect(await listMembers(world.device(), pad, null)).toMatchObject({ kind: "failed", reason: "removed" });
    expect(await deleteSpace(world.device(), phone)).toEqual({ kind: "done" });
    expect(await claimJoin(world.device(), waiting)).toMatchObject({ kind: "failed", reason: "no-join" });
  });

  it("lists the members with If-None-Match, and a join or a removal changes the list", async () => {
    const world = await clientWorld();
    const phone = await created(world);
    const first = await listMembers(world.device(), phone, null);
    if (first.kind !== "members") throw new Error("list");
    expect(await listMembers(world.device(), phone, first.seq)).toEqual({ kind: "unchanged" });
    const pad = await joined(world, phone);
    const after = await listMembers(world.device(), phone, first.seq);
    expect(after.kind === "members" && after.members.map((one) => one.label)).toEqual(["iPhone", "iPad"]);
    if (after.kind !== "members") return;
    await removeMember(world.device(), pad, pad.slot);
    const left = await listMembers(world.device(), phone, after.seq);
    expect(left.kind === "members" && left.members.map((one) => one.slot)).toEqual([phone.slot]);
    // Removed before: done all the same.
    expect(await removeMember(world.device(), phone, pad.slot)).toEqual({ kind: "done" });
  });

  it("removing the last device or deleting the space leaves nothing on the server", async () => {
    const world = await clientWorld();
    const phone = await created(world);
    const pad = await joined(world, phone);
    expect(await deleteSpace(world.device(), pad)).toEqual({ kind: "done" });
    expect(await listMembers(world.device(), phone, null)).toMatchObject({ kind: "failed", reason: "removed" });
    const alone = await created(world);
    expect(await removeMember(world.device(), alone, alone.slot)).toEqual({ kind: "done" });
    expect(await world.fake.rows("SELECT id FROM relay_space")).toEqual([]);
    expect(await world.fake.rows("SELECT slot FROM relay_device")).toEqual([]);
  });

  it("a join that doesn't open with the code is taken back: the new slot is deleted and nothing is kept", async () => {
    const world = await clientWorld();
    const phone = await created(world);
    const typed = await code(world, phone);
    // A server that hands the claim another join's blob (sealed under another code).
    const other = await created(world);
    const otherCode = await code(world, other);
    const deps = world.device();
    const swapping: ClientDeps = {
      platform,
      async http(request) {
        const answer = await deps.http(request);
        if (request.path !== "join/claim" || !answer || answer.status !== 201) return answer;
        const theirs = await deps.http({ ...request, body: JSON.stringify({ ...JSON.parse(String(request.body)), lookup: await lookupOf(otherCode) }) });
        const blob = theirs ? JSON.parse(new TextDecoder().decode(theirs.body)).blob : "";
        const body = { ...JSON.parse(new TextDecoder().decode(answer.body)), blob };
        return { ...answer, body: new TextEncoder().encode(JSON.stringify(body)) };
      },
    };
    expect(await claimJoin(swapping, typed)).toMatchObject({ kind: "failed", reason: "broken" });
    const listed = await listMembers(world.device(), phone, null);
    expect(listed.kind === "members" && listed.members.map((one) => one.slot)).toEqual([phone.slot]);
  });

  it("refusals: 8 devices are full; the brake's first step refuses new devices; the invite gate works for the e2e", async () => {
    const world = await clientWorld();
    const phone = await created(world, world.device(), inviteCreation(world.fake.invite));
    for (let i = 0; i < 7; i++) await joined(world, phone, `Gerät ${i}`);
    expect(await issueJoin(world.device(), phone, "iPhone")).toMatchObject({ kind: "failed", reason: "devices-full" });
    const world2 = await clientWorld();
    const lone = await created(world2);
    const waiting = await code(world2, lone);
    await world2.brake(1);
    expect(await claimJoin(world2.device(), waiting)).toMatchObject({ kind: "failed", reason: "new-devices" });
    expect(await createSpace(world2.device(), attested)).toMatchObject({ kind: "failed", reason: "new-devices" });
    await world2.brake(3);
    expect(await listMembers(world2.device(), lone, null)).toMatchObject({ kind: "failed", reason: "paused" });
  });
});

async function lookupOf(typed: string): Promise<string> {
  const read = readJoinCode(typed);
  if (read.kind !== "ok") throw new Error("code");
  return joinLookup(platform, read.code);
}
