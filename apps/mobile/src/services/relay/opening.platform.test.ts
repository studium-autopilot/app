/**
 * `openRead` (`opening.ts`) where the platform fails during an open: two opens that disagree are the platform's (`pending`, read
 * again), and a throw the package reads as a verdict of its own is named in docs/sync.md as what is left.
 */
import { describe, expect, it } from "vitest";
import { deriveSpaceKeys, sealFile, type RelayPlatform, type SpaceKeys } from "@studium-autopilot/relay";
import { openRead } from "./opening";
import { relayPlatformForTests as platform } from "./testing/relayWorld";

const ref = { space: "space-1", device: "dPhone000001", name: "state.json" };

async function keysFive(): Promise<SpaceKeys> {
  const derived = await deriveSpaceKeys(platform, new Uint8Array(32).fill(5));
  if (derived.kind !== "ok") throw new Error("keys");
  return derived.keys;
}

describe("openRead where the platform fails", () => {
  it("reads a throw inside gunzip on both opens as `unreadable` (docs/sync.md names it as left)", async () => {
    const keys = await keysFive();
    const sealed = await sealFile(platform, keys, ref, JSON.stringify({ v: 1, rows: [] }));
    if (sealed.kind !== "sealed") throw new Error("sealing");
    const oom: RelayPlatform = { ...platform, gunzip: async () => { throw new RangeError("Array buffer allocation failed"); } };
    // gzip.ts catches the throw as `gzip`, which reads as bytes a holder of S sealed that never open.
    expect(await openRead(oom, keys, ref, sealed.bytes)).toEqual({ kind: "unreadable" });
  });

  it("reads two opens that disagree as `pending`: the tag verified once (bad padding), then the platform failed", async () => {
    const keys = await keysFive();
    const aad = platform.utf8Encode(`studium-autopilot relay file v1\n${ref.space}\n${ref.device}\n${ref.name}`);
    const iv = platform.crypto.randomBytes(12);
    // A padded block whose length field points past its end: `unpad` refuses it, after the tag verified.
    const plain = new Uint8Array(4096).fill(0xff);
    const box = await platform.crypto.aesGcmEncrypt(keys.file, iv, plain, aad);
    const bytes = new Uint8Array([1, ...iv, ...box]);
    expect(await openRead(platform, keys, ref, bytes)).toEqual({ kind: "unreadable" });
    let call = 0;
    const secondFails: RelayPlatform = {
      ...platform,
      crypto: { ...platform.crypto, aesGcmDecrypt: async (k, i, d, a) => (call++ === 1 ? null : platform.crypto.aesGcmDecrypt(k, i, d, a)) },
    };
    expect(await openRead(secondFails, keys, ref, bytes)).toEqual({ kind: "pending" });
  });
});
