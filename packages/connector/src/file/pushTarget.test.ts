import { describe, expect, it } from "vitest";
import { nodePlatform } from "../testing";
import { sealFileRequest } from "./requestBlob";
import {
  MAX_PUSH_TOKEN,
  MAX_SEALED_PUSH_BYTES,
  openPushTarget,
  readPushTarget,
  sealPushTarget,
  type PushTarget,
} from "./pushTarget";
import { counting, FILE_KEY, FILE_LINK, hex } from "./testing";

const platform = nodePlatform();
/** Invented tokens in each service's shape. */
const APNS: PushTarget = { kind: "apns", token: "a1".repeat(32), sandbox: false };
const FCM: PushTarget = { kind: "fcm", token: `cTest0123456789:APA91b${"x".repeat(140)}` };

describe("a sealed push target", () => {
  it("golden: version, IV and AES-256-GCM over the JSON, byte for byte", async () => {
    const blob = await sealPushTarget(counting(0x60), FILE_KEY, FILE_LINK, APNS);
    const json = `{"kind":"apns","token":"${APNS.token}","sandbox":false}`;
    expect(blob.length).toBe(1 + 12 + json.length + 16);
    expect(hex(blob.subarray(0, 13))).toBe("01606162636465666768696a6b");
    const plain = await platform.crypto.aesGcmDecrypt(
      FILE_KEY,
      blob.subarray(1, 13),
      blob.subarray(13),
      platform.utf8Encode(`studium-autopilot push v1\n${FILE_LINK}`),
    );
    expect(plain && new TextDecoder().decode(plain)).toBe(json);
  });

  it("opens for its link under K, and for no other link, key, or as a file request", async () => {
    for (const target of [APNS, { ...APNS, sandbox: true }, FCM]) {
      const blob = await sealPushTarget(platform, FILE_KEY, FILE_LINK, target);
      expect(await openPushTarget(platform, FILE_KEY, FILE_LINK, blob)).toEqual(target);
      expect(await openPushTarget(platform, FILE_KEY, "link-cccccccccccccccccc", blob)).toBeNull();
      expect(await openPushTarget(platform, new Uint8Array(32).fill(6), FILE_LINK, blob)).toBeNull();
    }
    const request = await sealFileRequest(platform, FILE_KEY, FILE_LINK, "file-bbbbbbbbbbbbbbbbbb", {
      document: "1",
      pages: null,
    });
    expect(await openPushTarget(platform, FILE_KEY, FILE_LINK, request)).toBeNull();
  });

  it("stays within its cap with the longest token", async () => {
    const longest: PushTarget[] = [
      { kind: "apns", token: "ab".repeat(MAX_PUSH_TOKEN / 2), sandbox: true },
      { kind: "fcm", token: "x".repeat(MAX_PUSH_TOKEN) },
    ];
    for (const target of longest)
      expect((await sealPushTarget(platform, FILE_KEY, FILE_LINK, target)).length).toBeLessThanOrEqual(
        MAX_SEALED_PUSH_BYTES,
      );
  });

  it("reads only a token in its service's shape, of at most 256 characters", () => {
    for (const wrong of [
      { kind: "apns", token: "A1".repeat(32) },
      { kind: "apns", token: "a1".repeat(31) },
      { kind: "apns", token: `${"a1".repeat(32)}a` },
      { kind: "apns", token: "a1".repeat(32), sandbox: "yes" },
      { kind: "fcm", token: "short" },
      { kind: "fcm", token: `${"x".repeat(40)} ${"y".repeat(10)}` },
      { kind: "fcm", token: "x".repeat(MAX_PUSH_TOKEN + 1) },
      { kind: "desktop", token: "a1".repeat(32) },
      null,
    ]) {
      expect(readPushTarget(wrong), JSON.stringify(wrong)).toBeNull();
    }
    expect(readPushTarget({ kind: "apns", token: "a1".repeat(32) })).toEqual({
      kind: "apns",
      token: "a1".repeat(32),
      sandbox: false,
    });
  });
});
