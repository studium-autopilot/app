import { afterEach, describe, expect, it, vi } from "vitest";
import { checkPlatform, type RelayPlatform } from "@studium-autopilot/relay";
import { BROKEN_PLATFORMS } from "@studium-autopilot/relay/testing";
import { aesDecryptAsync, AESEncryptionKey, AESSealedData } from "expo-crypto";
import { appAttestProof } from "../../native/appAttestProof";
import { memorySecretStore } from "../../native/credentials";
import { relayHttp } from "../../native/relayHttp";
import { relayPlatform } from "../../native/sealing";
import { onAndroid9 } from "../../native/testing/android9Aes";
import { relayDeps } from "./deps";
import { relayKeychain } from "./keychain";
import { FAKE_APP_ATTEST, relayPlatformForTests, relayWorld, type RelayWorld } from "./testing/relayWorld";

// Counts the self-check's runs; it still runs the real check.
vi.mock("@studium-autopilot/relay", async (importOriginal) => {
  const relay = await importOriginal<{ checkPlatform: typeof checkPlatform }>();
  return { ...relay, checkPlatform: vi.fn(relay.checkPlatform) };
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.mocked(checkPlatform).mockClear();
});

/** The store's relay deps over the fake with `platform`, and what they logged. */
function depsOver(world: RelayWorld, platform: RelayPlatform, secrets = memorySecretStore()) {
  const log: string[] = [];
  const deps = relayDeps({
    http: relayHttp(world.fake.origin, world.fetch()),
    platform,
    creation: appAttestProof(platform, FAKE_APP_ATTEST),
    secrets,
    clock: world.clock,
    onError: (error) => void world.errors.push(error),
    log: (line) => void log.push(line),
  });
  return { ...deps, log, secrets };
}

/** The app's platform with expo-crypto's plaintext taken as it comes, without `native/sealing.ts`'s cut. */
const uncut: RelayPlatform = {
  ...relayPlatform,
  crypto: {
    ...relayPlatform.crypto,
    async aesGcmDecrypt(key, iv, ciphertext, aad) {
      try {
        return await aesDecryptAsync(AESSealedData.fromParts(iv, ciphertext, 16), await AESEncryptionKey.import(key), {
          additionalData: aad,
        });
      } catch {
        return null;
      }
    },
  },
};

describe("the relay's deps over a platform that fails the self-check", () => {
  for (const [name, broken, step] of BROKEN_PLATFORMS) {
    it(`${name}: unavailable, every step that seals or opens unsupported, nothing sent; leaving still goes`, async () => {
      const world = await relayWorld();
      const secrets = memorySecretStore();
      const held = await world.connect(secrets);
      const { relay, relaySetup, log } = depsOver(world, broken(relayPlatformForTests), secrets);
      const unsupported = { kind: "failed", reason: "unsupported" };
      expect({
        availability: await relay.availability(),
        list: await relay.list(null),
        read: await relay.read({ device: "d0abc123def45", name: "state.json", version: "1" }, 10_000),
        write: await relay.write("d0abc123def45", "state.json", "{}"),
        create: await relaySetup.create("iPhone", true),
        join: await relaySetup.join("K7Q2M-9XH4T-3RW8B-ZP6NA", "iPhone", false),
        issueCode: await relaySetup.issueCode("iPhone"),
        members: await relaySetup.members(null),
        canCreate: relaySetup.canCreate(),
      }).toEqual({
        availability: { kind: "unavailable" },
        list: { kind: "unavailable" },
        read: { kind: "pending" },
        write: { kind: "failed" },
        create: unsupported,
        join: unsupported,
        issueCode: unsupported,
        members: unsupported,
        canCreate: false,
      });
      expect(world.sent).toEqual([]);
      expect(log).toEqual([`relay self-check failed: ${step}`]);
      expect(await relayKeychain(secrets).space()).toEqual(held);

      // Leaving neither seals nor opens: the device is deleted on the server all the same.
      await relaySetup.leave();
      await relay.cleanUp?.();
      expect(world.sent.map((request) => request.method)).toEqual(["DELETE"]);
      expect(await relaySetup.deletionsWaiting()).toBe(false);
    });
  }
});

describe("the self-check's runs", () => {
  it("run once per process: when the relay's deps are made, never again for a sync or a step", async () => {
    const world = await relayWorld();
    const { relay, relaySetup } = depsOver(world, relayPlatformForTests);
    expect(await relaySetup.create("iPhone", true)).toEqual({ kind: "created" });
    expect(vi.mocked(checkPlatform)).toHaveBeenCalledTimes(1);
    await relay.availability();
    await relay.list(null);
    await relaySetup.members(null);
    expect(vi.mocked(checkPlatform)).toHaveBeenCalledTimes(1);
  });
});

describe("Android 9's expo-crypto through the app's platform (`native/sealing.ts`)", () => {
  it("fails the self-check taken as it comes, and passes with its plaintext cut to its length", async () => {
    const world = await relayWorld();
    expect(await checkPlatform(uncut)).toEqual({ kind: "ok" });
    onAndroid9();
    const raw = depsOver(world, uncut);
    const trimmed = depsOver(world, relayPlatform);
    expect(await raw.relaySetup.join("K7Q2M-9XH4T-3RW8B-ZP6NA", "Android", false)).toEqual({
      kind: "failed",
      reason: "unsupported",
    });
    expect(await trimmed.relay.availability()).toEqual({ kind: "unavailable", reason: "no-key" });
    expect([raw.log, trimmed.log]).toEqual([["relay self-check failed: file"], ["relay self-check ok"]]);
  });
});
