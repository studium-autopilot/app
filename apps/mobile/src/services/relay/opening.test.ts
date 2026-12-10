/**
 * What a read's body is: only bytes that never open count as read (`unreadable`); a body cut on the way and a platform that
 * failed are `pending`, read again at the next sync. Before, every way a body failed to open was `unreadable`: a cut body, or
 * one opened while expo-crypto failed (which reads as a tag that didn't verify), was marked read at its version and its rows
 * stayed away until its device changed the file, a past month's for good.
 */
import { describe, expect, it } from "vitest";
import { deriveSpaceKeys, MAX_TEXT_BYTES, sealFile, type RelayPlatform, type SpaceKeys } from "@studium-autopilot/relay";
import { sealedBytes } from "@studium-autopilot/relay/testing";
import { openRead } from "./opening";
import { relayPlatformForTests } from "./testing/relayWorld";

const platform = relayPlatformForTests;
const ref = { space: "space-1", device: "dPhone000001", name: "state.json" };
const TEXT = JSON.stringify({ v: 1, rows: [["todo", "a", "Vorher"]] });

/** Bytes of a sealed length and the known envelope version whose tag never verifies. */
function garbage(): Uint8Array {
  const bytes = sealedBytes(1);
  bytes[0] = 1;
  return bytes;
}

async function sealed(): Promise<{ keys: SpaceKeys; bytes: Uint8Array }> {
  const derived = await deriveSpaceKeys(platform, new Uint8Array(32).fill(5));
  if (derived.kind !== "ok") throw new Error("keys");
  const file = await sealFile(platform, derived.keys, ref, TEXT);
  if (file.kind !== "sealed") throw new Error("sealing");
  return { keys: derived.keys, bytes: file.bytes };
}

/** The test platform, its decrypt answering `failure` (null: as expo-crypto's errors read; or a throw) for the calls `fails` picks. */
function failing(fails: (call: number) => boolean, failure: "null" | "throw" = "null"): RelayPlatform {
  let call = 0;
  return {
    ...platform,
    crypto: {
      ...platform.crypto,
      aesGcmDecrypt: async (key, iv, data, aad) => {
        if (!fails(call++)) return platform.crypto.aesGcmDecrypt(key, iv, data, aad);
        if (failure === "throw") throw new Error("Calling the 'decryptAsync' function has failed");
        return null;
      },
    },
  };
}

describe("a read's body", () => {
  it("is the file when it opens", async () => {
    const { keys, bytes } = await sealed();
    expect(await openRead(platform, keys, ref, bytes)).toEqual({ kind: "ok", text: TEXT });
  });

  it("cut to a length no sealing makes is pending: the server stores no such body, so it was cut on the way", async () => {
    const { keys, bytes } = await sealed();
    for (const length of [0, 1, 29, bytes.length - 1, Math.floor(bytes.length / 2)]) {
      expect(await openRead(platform, keys, ref, bytes.subarray(0, length))).toEqual({ kind: "pending" });
    }
  });

  it("opens when the platform failed once on it: a failed tag counts only when it fails again", async () => {
    const { keys, bytes } = await sealed();
    expect(await openRead(failing((call) => call === 0), keys, ref, bytes)).toEqual({ kind: "ok", text: TEXT });
  });

  it("is pending while the platform opens nothing, not even a file it seals itself", async () => {
    const { keys, bytes } = await sealed();
    expect(await openRead(failing(() => true), keys, ref, bytes)).toEqual({ kind: "pending" });
  });

  it("is pending when the platform throws", async () => {
    const { keys, bytes } = await sealed();
    expect(await openRead(failing(() => true, "throw"), keys, ref, bytes)).toEqual({ kind: "pending" });
    // A tag that failed, then a throw when opened again: nothing is known of the bytes.
    expect(await openRead(failing((call) => call === 1, "throw"), keys, ref, garbage())).toEqual({ kind: "pending" });
  });

  it("never opening is unreadable: changed bytes, another place", async () => {
    const { keys, bytes } = await sealed();
    const changed = bytes.slice();
    changed[40] = (changed[40] ?? 0) ^ 1;
    for (const body of [changed, garbage()]) expect(await openRead(platform, keys, ref, body)).toEqual({ kind: "unreadable" });
    expect(await openRead(platform, keys, { ...ref, name: "learning-2026-11.jsonl" }, bytes)).toEqual({ kind: "unreadable" });
  });

  it("an envelope whose first byte this app doesn't know is a newer app's: `newer`, never `unreadable`, also where the platform fails", async () => {
    const { keys, bytes } = await sealed();
    for (const first of [0, 2, 255]) {
      const unknown = bytes.slice();
      unknown[0] = first;
      expect(await openRead(platform, keys, ref, unknown)).toEqual({ kind: "newer" });
      expect(await openRead(failing(() => true), keys, ref, unknown)).toEqual({ kind: "newer" });
    }
  });

  it("too large once inflated is unreadable after one walk, the platform's gunzip never asked", async () => {
    const { keys } = await sealed();
    // A bomb: a short text whose gzip inflates past the limit, as no app seals but a server could store.
    const bomb: RelayPlatform = { ...platform, gzip: () => platform.gzip(new Uint8Array(MAX_TEXT_BYTES + 1)) };
    let gunzips = 0;
    const counting: RelayPlatform = { ...platform, gunzip: (data, max) => (gunzips++, platform.gunzip(data, max)) };
    const file = await sealFile(bomb, keys, ref, TEXT);
    if (file.kind !== "sealed") throw new Error("sealing");
    let decrypts = 0;
    const opened = await openRead({ ...counting, crypto: { ...counting.crypto, aesGcmDecrypt: (...args) => (decrypts++, platform.crypto.aesGcmDecrypt(...args)) } }, keys, ref, file.bytes);
    expect([opened, gunzips, decrypts]).toEqual([{ kind: "unreadable" }, 0, 1]);
  });
});
