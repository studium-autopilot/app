/**
 * The Windows main process's relay over a platform that fails the self-check (docs/relay.md › The self-check): `mainRelay.ts`
 * makes its backend and setup steps through the app's `relayDeps`, so the PC's crypto is held to the same goldens as every
 * device's, once per process. Called through the channels as the page calls them, against the relay's HTTP-level fake.
 */
import { BROKEN_PLATFORMS } from "@studium-autopilot/relay/testing";
import { beforeEach, describe, expect, it } from "vitest";
import { memorySecretStore } from "../../../../mobile/src/native/credentials";
import { relayKeychain } from "../../../../mobile/src/services/relay/keychain";
import { relayPlatformForTests, relayWorld, type RelayWorld } from "../../../../mobile/src/services/relay/testing/relayWorld";
import { CHANNELS } from "../../channels";
import { mainPc } from "./testing/mainPc";

const PC = "dpc0000000001";
const FILE = { device: "dphone0000001", name: "state.json", version: "1" };

let world: RelayWorld;
beforeEach(async () => {
  world = await relayWorld();
});

describe("the Windows app's relay and the self-check", () => {
  for (const [name, broken, step] of BROKEN_PLATFORMS) {
    it(`${name}: the join and the code answer unsupported, the sync is unavailable, nothing is asked; the log names the step`, async () => {
      const held = await world.connect(memorySecretStore());
      const pc = mainPc(world, { platform: broken(relayPlatformForTests) });
      const unsupported = { kind: "failed", reason: "unsupported" };
      expect(await pc.call(CHANNELS.relayJoin, "K7Q2M-9XH4T-3RW8B-ZP6NA", "Windows-PC", false, 1)).toEqual(unsupported);
      await relayKeychain(pc.vault).saveSpace(held);
      expect({
        availability: await pc.call(CHANNELS.relayAvailability),
        list: await pc.call(CHANNELS.relayList, null),
        read: await pc.call(CHANNELS.relayRead, FILE, 10_000),
        write: await pc.call(CHANNELS.relayWrite, PC, "state.json", "{}"),
        issueCode: await pc.call(CHANNELS.relayIssueCode, "Windows-PC"),
        members: await pc.call(CHANNELS.relayMembers, null),
      }).toEqual({
        availability: { kind: "unavailable" },
        list: { kind: "unavailable" },
        read: { kind: "pending" },
        write: { kind: "failed" },
        issueCode: unsupported,
        members: unsupported,
      });
      expect(pc.asked).toEqual([]);
      expect(world.logs).toEqual([`relay self-check failed: ${step}`]);
    });
  }

  it("passes WebCrypto once per process, whatever the PC calls after", async () => {
    const held = await world.connect(memorySecretStore());
    const pc = mainPc(world);
    await relayKeychain(pc.vault).saveSpace(held);
    for (let round = 0; round < 3; round++) {
      expect(await pc.call(CHANNELS.relayAvailability)).toEqual({ kind: "ready", account: held.space });
      expect(await pc.call(CHANNELS.relayList, null)).toMatchObject({ kind: "listing" });
      expect(await pc.call(CHANNELS.relayWrite, PC, "state.json", `{"round":${round}}`)).toMatchObject({ kind: "ok" });
    }
    expect(world.logs).toEqual(["relay self-check ok"]);
  });
});

