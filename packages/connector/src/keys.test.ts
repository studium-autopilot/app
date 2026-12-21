import { describe, expect, it } from "vitest";
import { base64url, fromBase64url, readKey, sameBytes } from "./bytes";
import { hashSecret, newToken, tokenOwner, unwrapKey, wrapKey } from "./keys";
import { formatPairingCode, newPairingCode, pairingLookup, readPairingCode } from "./pairingCode";
import { nodePlatform } from "./testing";

const platform = nodePlatform();
const K = new Uint8Array(32).map((_, i) => i);
const secret = (text: string) => platform.utf8Encode(text);

describe("wrapped keys", () => {
  it("open only with the secret, purpose and owner they were wrapped for", async () => {
    const wrapped = await wrapKey(platform, secret("token-a"), "access", "grant-a", K);
    expect(await unwrapKey(platform, secret("token-a"), "access", "grant-a", wrapped)).toEqual(K);
    expect(await unwrapKey(platform, secret("token-b"), "access", "grant-a", wrapped)).toBeNull();
    expect(await unwrapKey(platform, secret("token-a"), "refresh", "grant-a", wrapped)).toBeNull();
    expect(await unwrapKey(platform, secret("token-a"), "access", "grant-b", wrapped)).toBeNull();
    const bytes = fromBase64url(wrapped) as Uint8Array;
    bytes[20] = (bytes[20] as number) ^ 1;
    expect(await unwrapKey(platform, secret("token-a"), "access", "grant-a", base64url(bytes))).toBeNull();
    expect(await unwrapKey(platform, secret("token-a"), "access", "grant-a", "short")).toBeNull();
  });

  it("take only 32-byte keys, and AES-GCM only 32-byte keys", async () => {
    await expect(wrapKey(platform, secret("t"), "access", "g", new Uint8Array(16))).rejects.toThrow("32 bytes");
    await expect(
      platform.crypto.aesGcmEncrypt(new Uint8Array(16), new Uint8Array(12), new Uint8Array(1), new Uint8Array()),
    ).rejects.toThrow("32-byte key");
  });
});

describe("tokens and secrets", () => {
  it("name their owner and hide nothing else in their form", async () => {
    const token = newToken(platform, "AAAAAAAAAAAAAAAAAAAAAA");
    expect(tokenOwner(token)).toBe("AAAAAAAAAAAAAAAAAAAAAA");
    for (const bad of [
      "",
      "nodot",
      "AAAAAAAAAAAAAAAAAAAAAA.",
      "short.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      `${token}x`,
    ])
      expect(tokenOwner(bad), bad).toBeNull();
    expect(await hashSecret(platform, token)).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(await hashSecret(platform, token)).not.toContain(token.split(".")[1]);
  });

  it("decode base64url strictly: one spelling per value", () => {
    expect(fromBase64url("AQ")).toEqual(new Uint8Array([1]));
    expect(fromBase64url("AR")).toBeNull();
    expect(fromBase64url("A+")).toBeNull();
    expect(fromBase64url("A")).toBeNull();
    expect(readKey(base64url(K), 32)).toEqual(K);
    expect(readKey(base64url(K.subarray(0, 31)), 32)).toBeNull();
    expect(sameBytes(K, new Uint8Array(K))).toBe(true);
    expect(sameBytes(K, K.subarray(1))).toBe(false);
  });
});

describe("pairing codes", () => {
  it("are 10 Crockford characters, shown in three groups, read in any spelling", async () => {
    const codes = new Set(Array.from({ length: 200 }, () => newPairingCode(platform)));
    expect(codes.size).toBe(200);
    for (const code of codes) expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{10}$/);
    expect(formatPairingCode("K7QM4XPA9R")).toBe("K7QM-4XPA-9R");
    expect(readPairingCode(" k7qm-4xpa-9r ")).toBe("K7QM4XPA9R");
    expect(readPairingCode("O1IL-0000-00")).toBe("0111000000");
    expect(readPairingCode("K7QM-4XPA-9U")).toBeNull();
    expect(readPairingCode("K7QM-4XPA")).toBeNull();
  });

  it("are looked up by an HMAC with the pepper, so the store's key says nothing without it", async () => {
    const pepper = new Uint8Array(32).fill(1);
    const lookup = await pairingLookup(platform, pepper, "K7QM4XPA9R");
    expect(lookup).not.toBe(await pairingLookup(platform, new Uint8Array(32).fill(2), "K7QM4XPA9R"));
    expect(lookup).not.toBe(await hashSecret(platform, "K7QM4XPA9R"));
  });
});
