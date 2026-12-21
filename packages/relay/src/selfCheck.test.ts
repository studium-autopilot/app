import { describe, expect, it } from "vitest";
import type { RelayPlatform } from "./platform";
import { checkPlatform } from "./selfCheck";
import { aadDropped, BROKEN_PLATFORMS, cutToLength, zerosAppended } from "./testing/brokenPlatforms";
import { webRelayPlatform as web } from "./testing/platforms";

describe("the platform's self-check", () => {
  it("passes WebCrypto and cutToLength(zerosAppended), and fails every broken platform at its expected step", async () => {
    expect(await checkPlatform(web)).toEqual({ kind: "ok" });
    expect(await checkPlatform(cutToLength(zerosAppended(web)))).toEqual({ kind: "ok" });
    for (const [name, broken, step] of BROKEN_PLATFORMS) {
      expect(await checkPlatform(broken(web)), name).toEqual({ kind: "failed", step });
    }
  });

  it("names each format step and fails closed on throwing, unverified, or unbounded-gunzip platforms", async () => {
    for (const step of ["name", "label", "join"] as const) {
      expect(await checkPlatform(aadDropped(web, (aad) => aad.startsWith(`studium-autopilot relay ${step} `)))).toEqual(
        { kind: "failed", step },
      );
    }
    const throwing: RelayPlatform = {
      ...web,
      crypto: { ...web.crypto, aesGcmDecrypt: () => Promise.reject(new Error("native AES failed")) },
    };
    expect(await checkPlatform(throwing)).toEqual({ kind: "failed", step: "file" });
    expect(await checkPlatform({ ...web, gunzip: (data) => web.gunzip(data, Number.MAX_SAFE_INTEGER) })).toEqual({
      kind: "failed",
      step: "file",
    });
    const sealedBy = new Map<string, Uint8Array>();
    const unverified: RelayPlatform = {
      ...web,
      crypto: {
        ...web.crypto,
        aesGcmEncrypt: async (key, iv, plain, aad) => {
          sealedBy.set(iv.join(","), plain.slice());
          return web.crypto.aesGcmEncrypt(key, iv, plain, aad);
        },
        aesGcmDecrypt: async (key, iv, data, aad) =>
          (await web.crypto.aesGcmDecrypt(key, iv, data, aad)) ?? sealedBy.get(iv.join(",")) ?? null,
      },
    };
    expect(await checkPlatform(unverified)).toEqual({ kind: "failed", step: "file" });
  });
});
