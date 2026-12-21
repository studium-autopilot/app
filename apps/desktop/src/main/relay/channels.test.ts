/**
 * Rule 10 guards on the Windows relay channels: S/T never returned to renderer, relay.* secret names refused, consent required,
 * earlier install's space deleted rather than reused, and server pauses obeyed.
 */
import { noCreation, sendLabel } from "@studium-autopilot/relay";
import { beforeEach, describe, expect, it } from "vitest";
import { relayKeeper } from "../../../../mobile/src/services/relay/keeper";
import { memorySecretStore } from "../../../../mobile/src/native/credentials";
import { desktopRelay } from "../../../../mobile/src/native/desktopRelay";
import { desktopSecrets } from "../../../../mobile/src/native/desktopSecrets";
import { relayHttp } from "../../../../mobile/src/native/relayHttp";
import { relayKeychain } from "../../../../mobile/src/services/relay/keychain";
import { RELAY_ORIGIN } from "../../../../mobile/src/services/relay/relayBackend";
import { holdsSecret, tokenSecrets } from "../../../../mobile/src/services/relay/testing/leaks";
import {
  relayPlatformForTests,
  relayWorld,
  type RelayWorld,
} from "../../../../mobile/src/services/relay/testing/relayWorld";
import { CHANNELS } from "../../channels";
import { mainPc, memoryVault } from "./testing/mainPc";

const PHONE = "dphone0000001";
const PC = "dpc0000000001";

let world: RelayWorld;
beforeEach(async () => {
  world = await relayWorld();
});

async function phoneOf() {
  const secrets = memorySecretStore();
  const space = await world.connect(secrets);
  const http = relayHttp(world.fake.origin, world.fetch());
  const keeper = relayKeeper({
    http,
    platform: relayPlatformForTests,
    secrets,
    clock: world.clock,
    creation: noCreation("unsupported"),
    onError: (e) => void world.errors.push(e),
  });
  await sendLabel({ http, platform: relayPlatformForTests }, space, "iPhone");
  const code = async () => {
    const issued = await keeper.issueCode("iPhone");
    if (issued.kind !== "code") throw new Error(issued.reason);
    return issued.code;
  };
  return { secrets, space, code, backend: world.backend(secrets) };
}

describe("Windows relay channels (rule 10)", () => {
  it("never return S, T or typed codes on any channel, require consent, and refuse all relay.* secret calls", async () => {
    const phone = await phoneOf();
    const pc = mainPc(world);
    const typed = await phone.code();

    // Consent required before any request or storage.
    await expect(pc.call(CHANNELS.relayJoin, typed, "Windows-PC", false, 0)).rejects.toThrow(/consent/);
    await expect(pc.call(CHANNELS.relayCreate, "Windows-PC", false, undefined)).rejects.toThrow(/consent/);
    expect(pc.asked).toEqual([]);

    // Join, sync read/write, issue code, members, remove, deleteSpace, createSpace.
    expect(await pc.call(CHANNELS.relayJoin, typed, "Windows-PC", false, 1)).toEqual({ kind: "joined", by: "iPhone" });
    const space = (await relayKeychain(pc.vault).space())!;
    const backend = desktopRelay(pc.bridgeRelay);
    await phone.backend.write(PHONE, "state.json", '{"v":1,"note":"vom Handy"}');
    const listing = await backend.list(null);
    const file = listing.kind === "listing" ? listing.files.find((f) => f.device === PHONE) : undefined;
    expect(file && (await backend.read(file, 20_000))).toEqual({ kind: "ok", text: '{"v":1,"note":"vom Handy"}' });
    expect(await backend.write(PC, "state.json", '{"v":1,"note":"vom PC"}')).toMatchObject({ kind: "ok" });
    const issued = (await pc.call(CHANNELS.relayIssueCode, "Windows-PC")) as { kind: string; code: string };
    expect(issued.kind).toBe("code");
    expect(await pc.call(CHANNELS.relayMembers, null)).toMatchObject({ kind: "members" });
    expect(await pc.call(CHANNELS.relayDeleteSpace)).toEqual({ kind: "ok" });
    await pc.call(CHANNELS.relayLeave);
    expect(await pc.call(CHANNELS.relayCreate, "Windows-PC", false, 1)).toEqual({ kind: "created" });
    const made = (await relayKeychain(pc.vault).space())!;

    const textOf = (answers: typeof pc.answers) =>
      JSON.stringify(answers, (_k, v: unknown) => (v instanceof Uint8Array ? Array.from(v) : v));
    const allText = textOf(pc.answers);
    for (const held of [space, made]) {
      expect(holdsSecret(allText, held.key)).toBe(false);
      for (const secret of tokenSecrets(held.token)) expect(holdsSecret(allText, secret)).toBe(false);
    }
    const nonIssue = textOf(pc.answers.filter((a) => a.channel !== CHANNELS.relayIssueCode));
    for (const code of [typed, issued.code]) expect(holdsSecret(nonIssue, code)).toBe(false);
    for (const url of pc.asked) expect(url.startsWith(`${RELAY_ORIGIN}/v1/sync/`)).toBe(true);

    // Every relay.* name refused on secret channels; other secrets still work.
    for (const name of ["relay.space", "relay.standing", "relay.delete", "RELAY.space"]) {
      await expect(pc.call(CHANNELS.secretGet, name)).rejects.toThrow(/main process/);
      await expect(pc.call(CHANNELS.secretSet, name, "{}")).rejects.toThrow(/main process/);
      await expect(pc.call(CHANNELS.secretDelete, name)).rejects.toThrow(/main process/);
    }
    const renderer = desktopSecrets(pc.bridgeSecrets);
    expect(await renderer.get("relay.space")).toBeNull();
    await expect(renderer.set("relay.space", "{}")).rejects.toThrow();
  });

  it("deletes an earlier install's space instead of reusing it", async () => {
    const left = memoryVault();
    const oldSpace = await world.connect(left);
    const fresh = mainPc(world, { vault: left, newDatabase: true });
    expect(await fresh.call(CHANNELS.relayAvailability)).toEqual({ kind: "unavailable", reason: "no-key" });
    expect(left.entries.has("relay.space")).toBe(false);
    await fresh.call(CHANNELS.relayCleanUp);
    expect(fresh.asked).toEqual([`${RELAY_ORIGIN}/v1/sync/devices/${oldSpace.slot}`]);
  });

  it("obeys server pauses", async () => {
    const phone = await phoneOf();
    const pc = mainPc(world);
    await pc.call(CHANNELS.relayJoin, await phone.code(), "Windows-PC", false, 1);
    await world.brake(3);
    pc.asked.length = 0;
    expect(await pc.call(CHANNELS.relayMembers, null)).toEqual({ kind: "failed", reason: "paused" });
    expect(await pc.call(CHANNELS.relayAvailability)).toEqual({ kind: "unavailable", reason: "paused" });
    expect(pc.asked).toHaveLength(1);
  });
});
