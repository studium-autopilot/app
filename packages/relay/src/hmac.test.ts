import { describe, expect, it } from "vitest";
import { hkdfSha256, hmacSha256 } from "./hmac";
import { counting, hex, nativeHkdf, nativeHmac, webRelayPlatform } from "./testing/platforms";
import { RFC4231, RFC5869 } from "./testing/vectors";

const { crypto } = webRelayPlatform;

describe("HMAC-SHA256 and HKDF-SHA256 on an injected SHA-256", () => {
  it.each(RFC4231)("RFC vectors: HMAC-SHA-256, RFC $name", async ({ key, data, mac }) => {
    expect(hex(await hmacSha256(crypto, key, data)).slice(0, mac.length)).toBe(mac);
  });

  it.each(RFC5869)("RFC vectors: HKDF-SHA-256, RFC $name (PRK and OKM)", async ({ ikm, salt, info, length, prk, okm }) => {
    expect(hex(await hmacSha256(crypto, salt, ikm))).toBe(prk);
    expect(hex(await hkdfSha256(crypto, ikm, salt, info, length))).toBe(okm);
  });

  it("agrees with WebCrypto's own HMAC and HKDF at the edges of SHA-256's 64-byte block and of HKDF's 32-byte steps", async () => {
    for (const keyLength of [0, 1, 32, 63, 64, 65, 200]) {
      const key = counting(keyLength, keyLength);
      const data = counting(7, 3 * keyLength + 1);
      expect(hex(await hmacSha256(crypto, key, data)), `key ${keyLength}`).toBe(hex(await nativeHmac(key, data)));
    }
    for (const length of [1, 31, 32, 33, 64, 255 * 32]) {
      const secret = counting(1, 32);
      const salt = counting(2, 26);
      const info = counting(3, 4);
      expect(hex(await hkdfSha256(crypto, secret, salt, info, length)), `length ${length}`).toBe(hex(await nativeHkdf(secret, salt, info, length)));
    }
  });

  it("refuses an HKDF length outside 1 to 255 × 32 bytes", async () => {
    for (const length of [0, 255 * 32 + 1, 1.5]) await expect(hkdfSha256(crypto, new Uint8Array(32), new Uint8Array(0), new Uint8Array(0), length)).rejects.toThrow(RangeError);
  });
});
