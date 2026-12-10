/** Cross-device crypto/format agreement: WebCrypto (Windows/Worker) and expo-crypto (mobile) seal and open identical bytes. */
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { openFile, sealFile } from "./envelope";
import { hkdfSha256, hmacSha256 } from "./hmac";
import { joinLookup, openJoin, sealJoin } from "./join";
import { newJoinCode, type JoinCode } from "./joinCode";
import { openLabel, sealLabel } from "./labels";
import { openName, pathIdOf, sealName } from "./names";
import type { RelayPlatform } from "./platform";
import { FILE, IV, MONTH, SLOT, SPACE_KEY, TEXT, golden, keysOf } from "./testing/fixtures";
import { counting, fromHex, hex, webRelayPlatform as web } from "./testing/platforms";
import { GCM_CASE_16, RFC4231, RFC5869 } from "./testing/vectors";

vi.mock("expo", () => ({
  NativeModule: class {},
  registerWebModule: (Module: new () => object) => new Module(),
  CodedError: class extends Error {
    constructor(readonly code: string, message: string) {
      super(message);
    }
  },
  UnavailabilityError: class extends Error {},
  requireNativeModule: () => {
    throw new Error("no native modules in Node");
  },
}));
vi.mock("../../../node_modules/expo-crypto/build/aes/ExpoCryptoAES.js", async () => ({
  default: (await import("../../../node_modules/expo-crypto/build/aes/ExpoCryptoAES.web.js")).default,
}));
vi.mock("../../../node_modules/expo-crypto/build/ExpoCrypto.js", async () => ({
  default: (await import("../../../node_modules/expo-crypto/build/ExpoCrypto.web.js")).default,
}));

const SEALING = fileURLToPath(new URL("../../../apps/mobile/src/native/sealing.ts", import.meta.url).href);
const { relayPlatform: expo } = (await import(/* @vite-ignore */ SEALING)) as { relayPlatform: RelayPlatform };
const PLATFORMS = [["WebCrypto", web], ["expo-crypto", expo]] as const;
const CODE = "K7Q2M9XH4T3RW8BZP6NA" as JoinCode;

describe("WebCrypto vs expo-crypto platform agreement", () => {
  it.each(PLATFORMS)("RFC HMAC/HKDF vectors and AES-256-GCM test case 16 on %s", async (_, platform) => {
    for (const { name, key, data, mac } of RFC4231) expect(hex(await hmacSha256(platform.crypto, key, data)), name).toBe(mac);
    for (const { name, ikm, salt, info, length, okm } of RFC5869) expect(hex(await hkdfSha256(platform.crypto, ikm, salt, info, length)), name).toBe(okm);
    const { key, iv, plain, aad, sealed } = GCM_CASE_16;
    expect(hex(await platform.crypto.aesGcmEncrypt(key, iv, plain, aad))).toBe(sealed);
    expect(hex((await platform.crypto.aesGcmDecrypt(key, iv, fromHex(sealed), aad)) ?? new Uint8Array(0))).toBe(hex(plain));
    expect(await platform.crypto.aesGcmDecrypt(key, iv, fromHex(sealed), aad.subarray(1))).toBeNull();
  });

  it("produces byte-identical keys, pathIds, lookups and sealed envelopes on both platforms", async () => {
    const made = await Promise.all(
      PLATFORMS.map(async ([, platform]) => {
        const keys = await keysOf(platform);
        const file = await sealFile(golden(platform, IV.file), keys, FILE, TEXT);
        const name = await sealName(golden(platform, IV.name), keys, MONTH);
        const label = await sealLabel(golden(platform, IV.label), keys, SLOT, "Windows-PC");
        const sealedLabel = label.kind === "sealed" ? label.sealedLabel : "";
        const join = await sealJoin(golden(platform, IV.join), CODE, { space: SLOT.space, spaceKey: SPACE_KEY, slot: SLOT.slot, sealedLabel });
        return {
          keyHex: [keys.file, keys.name, keys.path, keys.label].map(hex),
          file: file.kind === "sealed" ? hex(file.bytes) : file.kind,
          name,
          label,
          join,
          pathId: await pathIdOf(platform, keys, FILE.device, FILE.name),
          lookup: await joinLookup(platform, CODE),
        };
      }),
    );
    expect(made[1]).toEqual(made[0]);
    expect(made[0]?.pathId).toEqual({ kind: "ok", pathId: "Lz0-DocbA2IfI-Wmt5_02A" });
    expect(made[0]?.lookup).toBe("AuOxJ_LI0J0sQmAs-UTcIcA30DBncEfFf_GTOL_gmco");
  });

  it("round-trips file, name, label and join in both directions, and rejects wrong AAD, wrong key or flipped bit", async () => {
    for (const [sealer, opener] of [[expo, web], [web, expo]] as const) {
      const keys = await keysOf(sealer);
      const text = `${TEXT}\n`.repeat(100);
      const file = await sealFile(sealer, keys, MONTH, text);
      expect(file.kind === "sealed" && (await openFile(opener, keys, MONTH, file.bytes))).toEqual({ kind: "ok", text });
      const name = await sealName(sealer, keys, MONTH);
      expect(name.kind === "sealed" && (await openName(opener, keys, MONTH.space, name.pathId, name.sealedName))).toEqual({ kind: "ok", device: MONTH.device, name: MONTH.name });
      const label = await sealLabel(sealer, keys, SLOT, "iPad");
      expect(label.kind === "sealed" && (await openLabel(opener, keys, SLOT, label.sealedLabel))).toEqual({ kind: "ok", label: "iPad" });
      const code = newJoinCode(sealer);
      const payload = { space: SLOT.space, spaceKey: SPACE_KEY, slot: SLOT.slot, sealedLabel: label.kind === "sealed" ? label.sealedLabel : "" };
      const join = await sealJoin(sealer, code, payload);
      expect(join.kind === "sealed" && (await openJoin(opener, code, join.blob))).toEqual({ kind: "ok", payload });
    }
    const keys = await keysOf(expo);
    const file = await sealFile(web, keys, FILE, TEXT);
    if (file.kind !== "sealed") throw new Error("sealed");
    expect(await openFile(expo, keys, { ...FILE, space: "space-2" }, file.bytes)).toEqual({ kind: "failed", reason: "auth" });
    expect(await openFile(expo, await keysOf(expo, counting(0x11, 32)), FILE, file.bytes)).toEqual({ kind: "failed", reason: "auth" });
    const flipped = file.bytes.slice();
    flipped[file.bytes.length - 1]! ^= 0x80;
    expect(await openFile(expo, keys, FILE, flipped)).toEqual({ kind: "failed", reason: "auth" });
    expect(await sealFile(web, keys, FILE, `\uFEFF${TEXT}`)).toEqual({ kind: "byte-order-mark" });
  });
});
