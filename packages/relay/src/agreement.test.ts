/*
 * Every device kind must make and open the same bytes. iOS (and later Android) seal through the app's `native/sealing.ts`:
 * expo-crypto's JavaScript, whose native half is CryptoKit on iOS, and fflate. Node has no native half, so here its JavaScript
 * runs over its web half, as `apps/mobile/src/native/sealing.test.ts` does it; that CryptoKit's AES-GCM bytes match is the device
 * test's. Windows and the Worker pass WebCrypto and the web streams (the connector's `webPlatform`).
 */
import { fileURLToPath } from "node:url";
import { base64url } from "@studium-autopilot/connector/client";
import { describe, expect, it, vi } from "vitest";
import { sealBox } from "./box";
import { openFile, sealFile } from "./envelope";
import { hkdfSha256, hmacSha256 } from "./hmac";
import { joinLookup, openJoin, sealJoin } from "./join";
import { newJoinCode, type JoinCode } from "./joinCode";
import { relayKey } from "./keys";
import { openLabel, sealLabel } from "./labels";
import { NAME_BYTES, openName, pathIdOf, sealName } from "./names";
import type { RelayPlatform } from "./platform";
import { FILE, IV, MONTH, SLOT, SPACE_KEY, TEXT, golden, keysOf } from "./testing/fixtures";
import { counting, fromHex, hex, webRelayPlatform as web, withGzip } from "./testing/platforms";
import { fileProbes, labelProbes } from "./testing/probes";
import { GCM_CASE_16, RFC4231, RFC5869 } from "./testing/vectors";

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
vi.mock("../../../node_modules/expo-crypto/build/aes/ExpoCryptoAES.js", async () => ({
  default: (await import("../../../node_modules/expo-crypto/build/aes/ExpoCryptoAES.web.js")).default,
}));
vi.mock("../../../node_modules/expo-crypto/build/ExpoCrypto.js", async () => ({
  default: (await import("../../../node_modules/expo-crypto/build/ExpoCrypto.web.js")).default,
}));

// The app's module, outside this package's TypeScript project: imported by a path the compiler doesn't follow.
const SEALING = fileURLToPath(new URL("../../../apps/mobile/src/native/sealing.ts", import.meta.url).href);
/** The app's platform (`relayPlatform`), which its relay backend seals and opens with. */
const { relayPlatform: expo } = (await import(/* @vite-ignore */ SEALING)) as { relayPlatform: RelayPlatform };
const PLATFORMS = [
  ["WebCrypto", web],
  ["expo-crypto", expo],
] as const;
const CODE = "K7Q2M9XH4T3RW8BZP6NA" as JoinCode;

describe("WebCrypto vs expo-crypto platform agreement", () => {
  it.each(PLATFORMS)("RFC vectors on %s's SHA-256, and AES-256-GCM test case 16 both ways", async (_, platform) => {
    for (const { name, key, data, mac } of RFC4231) expect(hex(await hmacSha256(platform.crypto, key, data)).slice(0, mac.length), name).toBe(mac);
    for (const { name, ikm, salt, info, length, okm } of RFC5869) expect(hex(await hkdfSha256(platform.crypto, ikm, salt, info, length)), name).toBe(okm);
    const { key, iv, plain, aad, sealed } = GCM_CASE_16;
    expect(hex(await platform.crypto.aesGcmEncrypt(key, iv, plain, aad))).toBe(sealed);
    expect(hex((await platform.crypto.aesGcmDecrypt(key, iv, fromHex(sealed), aad)) ?? new Uint8Array(0))).toBe(hex(plain));
    expect(await platform.crypto.aesGcmDecrypt(key, iv, fromHex(sealed), aad.subarray(1))).toBeNull();
  });

  it("WebCrypto vs expo-crypto platform agreement: identical keys, pathIds, lookups and sealed bytes for the same inputs", async () => {
    const made = await Promise.all(
      PLATFORMS.map(async ([, platform]) => {
        const keys = await keysOf(platform);
        const file = await sealFile(golden(platform, IV.file), keys, FILE, TEXT);
        const name = await sealName(golden(platform, IV.name), keys, MONTH);
        const label = await sealLabel(golden(platform, IV.label), keys, SLOT, "Windows-PC");
        const sealedLabel = label.kind === "sealed" ? label.sealedLabel : "";
        const join = await sealJoin(golden(platform, IV.join), CODE, { space: SLOT.space, spaceKey: SPACE_KEY, slot: SLOT.slot, sealedLabel });
        const keyHex = [keys.file, keys.name, keys.path, keys.label].map(hex);
        return { keyHex, file: file.kind === "sealed" ? hex(file.bytes) : file.kind, name, label, join, pathId: await pathIdOf(platform, keys, FILE.device, FILE.name), lookup: await joinLookup(platform, CODE) };
      }),
    );
    expect(made[1]).toEqual(made[0]);
    expect(made[0]?.pathId).toEqual({ kind: "ok", pathId: "Lz0-DocbA2IfI-Wmt5_02A" });
    expect(made[0]?.lookup).toBe("AuOxJ_LI0J0sQmAs-UTcIcA30DBncEfFf_GTOL_gmco");
  });

  it.each([
    ["expo-crypto", "WebCrypto", expo, web],
    ["WebCrypto", "expo-crypto", web, expo],
  ] as const)("WebCrypto vs expo-crypto platform agreement: what %s seals with its own gzip, %s opens", async (_, __, sealer, opener) => {
    const keys = await keysOf(sealer);
    const text = `${TEXT}\n`.repeat(400);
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
  });

  it("nothing opens as another space, device or name, and a flipped bit fails, on expo-crypto too", async () => {
    const keys = await keysOf(expo);
    const file = await sealFile(web, keys, FILE, TEXT);
    if (file.kind !== "sealed") throw new Error("sealed");
    for (const ref of [{ ...FILE, space: "space-2" }, { ...FILE, device: "d0abc123def46" }, MONTH]) expect(await openFile(expo, keys, ref, file.bytes)).toEqual({ kind: "failed", reason: "auth" });
    for (const at of [1, 12, 13, 2_000, file.bytes.length - 1]) {
      const changed = file.bytes.slice();
      changed[at] = (changed[at] as number) ^ 0x80;
      expect(await openFile(expo, keys, FILE, changed), `byte ${at}`).toEqual({ kind: "failed", reason: "auth" });
    }
    expect(await openFile(expo, await keysOf(expo, counting(0x11, 32)), FILE, file.bytes)).toEqual({ kind: "failed", reason: "auth" });
  });

  // Inflating 32 MiB with fflate in JavaScript: 1.9 s on a quiet core, 8.6 s on one shared with four busy loops (5.12.2026), past
  // the 30 s guard on a busier PC. Slow by design, not a hang.
  it("the decompression bomb cap holds with fflate's gunzip on the device", async () => {
    const keys = await keysOf(expo);
    const bomb = await web.gzip(new Uint8Array(32 * 1024 * 1024 + 1));
    const sealed = await sealFile(withGzip(web, () => bomb), keys, FILE, TEXT);
    expect(sealed.kind === "sealed" && (await openFile(expo, keys, FILE, sealed.bytes))).toEqual({ kind: "failed", reason: "too-large" });
  }, 120_000);
});

/** What each platform makes of the same sealed bytes: [expo-crypto, WebCrypto]. */
const verdicts = <T>(open: (platform: RelayPlatform) => Promise<T>): Promise<T[]> => Promise.all([open(expo), open(web)]);

describe("one verdict on every device kind for what no device seals (P3, P4, P7)", async () => {
  const keys = await keysOf(web);
  const fileAad = web.utf8Encode(`studium-autopilot relay file v1\n${FILE.space}\n${FILE.device}\n${FILE.name}`);
  const labelAad = web.utf8Encode(`studium-autopilot relay label v1\n${SLOT.space}\n${SLOT.slot}`);

  it.each(fileProbes())("$name: $expected on expo-crypto and on WebCrypto", async ({ padded, expected }) => {
    const sealed = await sealBox(web, keys.file, padded, fileAad);
    const [onExpo, onWeb] = await verdicts((platform) => openFile(platform, keys, FILE, sealed));
    expect(onExpo).toEqual(onWeb);
    expect(onExpo?.kind === "ok" ? "ok" : onExpo?.reason).toBe(expected);
  });

  it.each(labelProbes())("$name: format on expo-crypto and on WebCrypto", async ({ plain }) => {
    const sealed = base64url(await sealBox(web, keys.label, plain, labelAad));
    expect(await verdicts((platform) => openLabel(platform, keys, SLOT, sealed))).toEqual([
      { kind: "failed", reason: "format" },
      { kind: "failed", reason: "format" },
    ]);
  });

  it("P4 a sealed name behind a byte-order mark: format on expo-crypto and on WebCrypto", async () => {
    const pathId = await pathIdOf(web, keys, FILE.device, FILE.name);
    if (pathId.kind !== "ok") throw new Error("valid");
    const aad = web.utf8Encode(`studium-autopilot relay name v1\n${FILE.space}\n${pathId.pathId}`);
    const plain = new Uint8Array(NAME_BYTES);
    plain.set([0xef, 0xbb, 0xbf, ...web.utf8Encode(`${FILE.device}/${FILE.name}`)]);
    const sealed = base64url(await sealBox(web, keys.name, plain, aad));
    expect(await verdicts((platform) => openName(platform, keys, FILE.space, pathId.pathId, sealed))).toEqual([
      { kind: "failed", reason: "format" },
      { kind: "failed", reason: "format" },
    ]);
  });

  it.each([
    ["P4 a join payload with malformed UTF-8 in a string", (json: Uint8Array) => Uint8Array.from([...json.subarray(0, -2), 0xc3, 0x28, ...json.subarray(-2)])],
    ["P4 a join payload behind a byte-order mark", (json: Uint8Array) => Uint8Array.from([0xef, 0xbb, 0xbf, ...json])],
  ] as const)("%s: payload on expo-crypto and on WebCrypto", async (_, change) => {
    const lookup = await joinLookup(web, CODE);
    const wrap = await relayKey(web, web.utf8Encode(CODE), "join wrap");
    const json = web.utf8Encode(JSON.stringify({ space: SLOT.space, key: base64url(SPACE_KEY), slot: SLOT.slot, label: "x" }));
    const blob = base64url(await sealBox(web, wrap, change(json), web.utf8Encode(`studium-autopilot relay join v1\n${lookup}`)));
    expect(await verdicts((platform) => openJoin(platform, CODE, blob))).toEqual([
      { kind: "failed", reason: "payload" },
      { kind: "failed", reason: "payload" },
    ]);
  });

  it("P7 a join payload with a member a later version adds: ok on expo-crypto and on WebCrypto", async () => {
    const lookup = await joinLookup(web, CODE);
    const wrap = await relayKey(web, web.utf8Encode(CODE), "join wrap");
    const label = await sealLabel(web, keys, SLOT, "iPad");
    const sealedLabel = label.kind === "sealed" ? label.sealedLabel : "";
    const json = web.utf8Encode(JSON.stringify({ space: SLOT.space, key: base64url(SPACE_KEY), slot: SLOT.slot, label: sealedLabel, extra: 1 }));
    const blob = base64url(await sealBox(web, wrap, json, web.utf8Encode(`studium-autopilot relay join v1\n${lookup}`)));
    const payload = { space: SLOT.space, spaceKey: SPACE_KEY, slot: SLOT.slot, sealedLabel };
    expect(await verdicts((platform) => openJoin(platform, CODE, blob))).toEqual([
      { kind: "ok", payload },
      { kind: "ok", payload },
    ]);
  });

  it("refuses to seal what it would refuse to open: a text or label that starts with U+FEFF", async () => {
    expect(await sealFile(web, keys, FILE, `\uFEFF${TEXT}`)).toEqual({ kind: "byte-order-mark" });
    expect(await sealLabel(web, keys, SLOT, "\uFEFFiPad")).toEqual({ kind: "invalid", part: "label" });
  });
});
