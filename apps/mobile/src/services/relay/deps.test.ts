import { afterEach, describe, expect, it, vi } from "vitest";
import { checkPlatform, type RelayPlatform } from "@studium-autopilot/relay";
import { BROKEN_PLATFORMS } from "@studium-autopilot/relay/testing";
import { aesDecryptAsync, AESEncryptionKey, AESSealedData } from "expo-crypto";
import AesModule from "../../../../../node_modules/expo-crypto/build/aes/ExpoCryptoAES.js";
import { appAttestProof } from "../../native/appAttestProof";
import { memorySecretStore } from "../../native/credentials";
import { relayHttp } from "../../native/relayHttp";
import { relayPlatform } from "../../native/sealing";
import { fleet } from "../sync/matrix/testing/fleet";
import { relayDeps } from "./deps";
import { relayKeychain } from "./keychain";
import { FAKE_APP_ATTEST, relayPlatformForTests, relayWorld, type RelayWorld } from "./testing/relayWorld";

// Counts the self-check's runs; it still runs the real check.
vi.mock("@studium-autopilot/relay", async (importOriginal) => {
  const relay = await importOriginal<{ checkPlatform: typeof checkPlatform }>();
  return { ...relay, checkPlatform: vi.fn(relay.checkPlatform) };
});

// expo-crypto's JavaScript over its web half, as `native/sealing.test.ts` runs it: the app's own binding, Node having no native one.
vi.mock("expo", () => ({
  NativeModule: class {},
  registerWebModule: (Module: new () => object) => new Module(),
  CodedError: class extends Error {
    constructor(
      readonly code: string,
      message: string,
    ) {
      super(message);
    }
  },
  UnavailabilityError: class extends Error {},
  requireNativeModule: () => {
    throw new Error("no native modules in Node");
  },
}));
vi.mock("../../../../../node_modules/expo-crypto/build/aes/ExpoCryptoAES.js", async () => ({
  default: (await import("../../../../../node_modules/expo-crypto/build/aes/ExpoCryptoAES.web.js")).default,
}));
vi.mock("../../../../../node_modules/expo-crypto/build/ExpoCrypto.js", async () => ({
  default: (await import("../../../../../node_modules/expo-crypto/build/ExpoCrypto.web.js")).default,
}));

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

/** expo-crypto's decryption before 58.0.9 on Android 9 and older (expo/expo#54151): 16 zero bytes behind every plaintext. */
function onAndroid9() {
  const decrypt = AesModule.decryptAsync.bind(AesModule) as (...args: unknown[]) => Promise<Uint8Array>;
  vi.spyOn(AesModule, "decryptAsync").mockImplementation(async (...args: unknown[]) => {
    const plaintext = await decrypt(...args);
    return Uint8Array.from([...plaintext, ...new Uint8Array(16)]);
  });
}

/** The app's platform with expo-crypto's plaintext taken as it comes, without `native/sealing.ts`'s cut. */
const uncut: RelayPlatform = {
  ...relayPlatform,
  crypto: {
    ...relayPlatform.crypto,
    async aesGcmDecrypt(key, iv, ciphertext, aad) {
      try {
        return await aesDecryptAsync(AESSealedData.fromParts(iv, ciphertext, 16), await AESEncryptionKey.import(key), { additionalData: aad });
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
    const f = await fleet();
    try {
      const phone = await f.add("iphone-both");
      await f.start(phone);
      const android = await f.add("android");
      await f.join(android, phone);
      expect(vi.mocked(checkPlatform)).toHaveBeenCalledTimes(2);
      for (let round = 0; round < 5; round++) for (const device of f.devices) expect((await device.sync()).relay?.kind).toBe("synced");
      await phone.rt.deps.relaySetup?.members(null);
      expect(vi.mocked(checkPlatform)).toHaveBeenCalledTimes(2);
    } finally {
      await f.close();
    }
  });
});

describe("Android 9's expo-crypto through the app's platform (`native/sealing.ts`)", () => {
  it("fails the self-check taken as it comes, and passes with its plaintext cut to its length", async () => {
    const world = await relayWorld();
    expect(await checkPlatform(uncut)).toEqual({ kind: "ok" });
    onAndroid9();
    const raw = depsOver(world, uncut);
    const trimmed = depsOver(world, relayPlatform);
    expect(await raw.relaySetup.join("K7Q2M-9XH4T-3RW8B-ZP6NA", "Android", false)).toEqual({ kind: "failed", reason: "unsupported" });
    expect(await trimmed.relay.availability()).toEqual({ kind: "unavailable", reason: "no-key" });
    expect([raw.log, trimmed.log]).toEqual([["relay self-check failed: file"], ["relay self-check ok"]]);
  });
});
