import { describe, expect, it } from "vitest";
import { sealBox } from "./box";
import { isSealedFileLength, MAX_TEXT_BYTES, openFile, sealFile } from "./envelope";
import { pad } from "./padding";
import { FILE, IV, MONTH, SPACE_KEY, TEXT, golden, keysOf } from "./testing/fixtures";
import { counting, hex, storedGzip, webRelayPlatform as web, withGzip } from "./testing/platforms";

/**
 * Opening a sealed file once per byte, and inflating 32 MiB, run in JavaScript: 1.7 s and 4.4 s on a quiet core, 9.7 s and 18.3 s
 * on one shared with four busy loops (5.12.2026), and past the 30 s guard on a busier PC. Slow by design, not a hang.
 */
const HEAVY_MS = 120_000;

const keys = await keysOf(web);
const aad = (ref = FILE) => web.utf8Encode(`studium-autopilot relay file v1\n${ref.space}\n${ref.device}\n${ref.name}`);

async function sealed(platform = golden(web, IV.file), ref = FILE, text = TEXT): Promise<Uint8Array> {
  const result = await sealFile(platform, keys, ref, text);
  if (result.kind !== "sealed") throw new Error(`not sealed: ${result.kind}`);
  return result.bytes;
}

describe("the file envelope", () => {
  it("golden: derives K_file from S and seals 0x01 ‖ IV ‖ AES-256-GCM(pad(gzip(text))) byte for byte", async () => {
    expect(hex(keys.file)).toBe("2cdac7fbae390a73df119bf0b60067c4b5a2af8753c23e7a4f998bb065aec480");
    expect(hex(keys.name)).toBe("7fa61aaef10731d972aa2691d4528e7ab5b26651fff2971447c3cc0fcd1994fb");
    expect(hex(keys.path)).toBe("4f4a6294e289098ca817387eaa8db054424b027b220f956a339721967ce611b3");
    expect(hex(keys.label)).toBe("8aa2dd7cb26f59ce42b08a91310f21d15188c2073a7d59f81fdc365e86252d99");
    const bytes = await sealed();
    expect(bytes.length).toBe(4_125);
    expect(hex(bytes.subarray(0, 13))).toBe("01a0a1a2a3a4a5a6a7a8a9aaab");
    expect(hex(bytes.subarray(-16))).toBe("bc72d8a1950db4e6cee77657ca60bb79");
    expect(hex(await web.crypto.sha256(bytes))).toBe("a66644c34f84886f2dc6b75f587c160278cb319f112c1d6030253ae038bb5a43");
    expect(await openFile(web, keys, FILE, bytes)).toEqual({ kind: "ok", text: TEXT });
  });

  it("golden: inside is a 4-byte big-endian length, the gzip and zeros to 4 KiB, under the place's associated data", async () => {
    const plain = await web.crypto.aesGcmDecrypt(keys.file, IV.file, (await sealed()).subarray(13), aad());
    const gzip = storedGzip(web.utf8Encode(TEXT));
    const expected = new Uint8Array(4_096);
    expected.set([0, 0, 0, gzip.length]);
    expected.set(gzip, 4);
    expect(plain && hex(plain)).toBe(hex(expected));
  });

  it("nothing opens as another space, device or name, or under another S", async () => {
    const bytes = await sealed(web);
    const other = await keysOf(web, counting(0x11, 32));
    for (const ref of [{ ...FILE, space: "space-2" }, { ...FILE, device: "d0abc123def46" }, MONTH]) {
      expect(await openFile(web, keys, ref, bytes), JSON.stringify(ref)).toEqual({ kind: "failed", reason: "auth" });
    }
    expect(await openFile(web, other, FILE, bytes)).toEqual({ kind: "failed", reason: "auth" });
    // The file's own K_file is the only key: the space's other keys don't open it either.
    expect(await openFile(web, { ...keys, file: keys.name }, FILE, bytes)).toEqual({ kind: "failed", reason: "auth" });
  });

  it("one flipped bit anywhere → failed: every byte of a sealed file, a different bit each", async () => {
    const bytes = await sealed();
    for (let at = 0; at < bytes.length; at++) {
      const changed = bytes.slice();
      changed[at] = (changed[at] as number) ^ (1 << at % 8);
      expect((await openFile(web, keys, FILE, changed)).kind, `byte ${at}`).toBe("failed");
    }
    const first = bytes.slice();
    first[0] = 2;
    expect(await openFile(web, keys, FILE, first)).toEqual({ kind: "failed", reason: "version" });
  }, HEAVY_MS);

  it("a length no sealing makes is `format`, before any decryption", async () => {
    const bytes = await sealed();
    for (const cut of [bytes.subarray(0, 0), bytes.subarray(0, 1), bytes.subarray(0, 4_124), bytes.subarray(0, 4_096), new Uint8Array([...bytes, 0])]) {
      expect(await openFile(web, keys, FILE, cut), `length ${cut.length}`).toEqual({ kind: "failed", reason: "format" });
    }
    expect([29 + 4_096, 29 + 8_192].map(isSealedFileLength)).toEqual([true, true]);
    expect([0, 29, 4_096, 29 + 4_095, 29 + 4_097, 29.5 + 4_096].map(isSealedFileLength)).toEqual([false, false, false, false, false, false]);
  });

  it("refuses inner bytes that sealing doesn't make: padding, gzip, UTF-8", async () => {
    const inner = async (plain: Uint8Array) => openFile(web, keys, FILE, await sealBox(web, keys.file, plain, aad()));
    const padded = pad(storedGzip(web.utf8Encode(TEXT)));
    padded[4_095] = 1;
    expect(await inner(padded)).toEqual({ kind: "failed", reason: "padding" });
    expect(await inner(pad(web.utf8Encode("not gzip")))).toEqual({ kind: "failed", reason: "gzip" });
    expect(await inner(pad(storedGzip(new Uint8Array([0xc3, 0x28]))))).toEqual({ kind: "failed", reason: "text" });
  });

  it("the decompression bomb cap: inflates at most 32 MiB, and a seal never makes what no device could open", async () => {
    const atCap = await web.gzip(new Uint8Array(MAX_TEXT_BYTES).fill(0x61));
    const past = await web.gzip(new Uint8Array(MAX_TEXT_BYTES + 1).fill(0x61));
    expect(past.length).toBeLessThan(64 * 1024);
    const bomb = await sealed(withGzip(web, () => past));
    expect(await openFile(web, keys, FILE, bomb)).toEqual({ kind: "failed", reason: "too-large" });
    const full = await openFile(web, keys, FILE, await sealed(withGzip(web, () => atCap)));
    expect(full.kind === "ok" && full.text.length).toBe(MAX_TEXT_BYTES);
    expect(await sealFile(web, keys, FILE, "a".repeat(MAX_TEXT_BYTES + 1))).toEqual({ kind: "too-large" });
    expect(await sealFile(web, keys, FILE, "ä".repeat(MAX_TEXT_BYTES / 2 + 1))).toEqual({ kind: "too-large" });
  }, HEAVY_MS);

  it("refuses a place that isn't well-formed, sealing and opening", async () => {
    expect(await sealFile(web, keys, { ...FILE, space: "a\nb" }, TEXT)).toEqual({ kind: "invalid", part: "space" });
    expect(await sealFile(web, keys, { ...FILE, device: "d1/state.json" }, TEXT)).toEqual({ kind: "invalid", part: "device" });
    expect(await sealFile(web, keys, { ...FILE, name: "" }, TEXT)).toEqual({ kind: "invalid", part: "name" });
    expect(await sealFile(web, keys, { ...FILE, name: "státe.json" }, TEXT)).toEqual({ kind: "invalid", part: "name" });
    expect(await openFile(web, keys, { ...FILE, name: "a/b" }, await sealed(web))).toEqual({ kind: "failed", reason: "invalid-part" });
  });

  it("seals with a fresh IV each time", async () => {
    const [one, two] = await Promise.all([sealed(web), sealed(web)]);
    expect(hex(one.subarray(1, 13))).not.toBe(hex(two.subarray(1, 13)));
    expect(SPACE_KEY.length).toBe(32);
  });
});
