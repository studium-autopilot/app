import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { sealBox } from "./box";
import { isSealedFileLength, openFile, sealFile } from "./envelope";
import { gunzipFile } from "./gzip";
import { pad, unpad } from "./padding";
import { FILE, IV, MONTH, TEXT, golden, keysOf } from "./testing/fixtures";
import { counting, hex, storedGzip, webRelayPlatform as web } from "./testing/platforms";

const keys = await keysOf(web);
const aad = (ref = FILE) => web.utf8Encode(`studium-autopilot relay file v1\n${ref.space}\n${ref.device}\n${ref.name}`);

async function sealed(platform = golden(web, IV.file), ref = FILE, text = TEXT): Promise<Uint8Array> {
  const result = await sealFile(platform, keys, ref, text);
  if (result.kind !== "sealed") throw new Error(`not sealed: ${result.kind}`);
  return result.bytes;
}

describe("the file envelope", () => {
  it("golden: derives K_file..K_label from S and seals byte for byte with 4 KiB padding", async () => {
    expect(hex(keys.file)).toBe("2cdac7fbae390a73df119bf0b60067c4b5a2af8753c23e7a4f998bb065aec480");
    expect(hex(keys.name)).toBe("7fa61aaef10731d972aa2691d4528e7ab5b26651fff2971447c3cc0fcd1994fb");
    expect(hex(keys.path)).toBe("4f4a6294e289098ca817387eaa8db054424b027b220f956a339721967ce611b3");
    expect(hex(keys.label)).toBe("8aa2dd7cb26f59ce42b08a91310f21d15188c2073a7d59f81fdc365e86252d99");
    const bytes = await sealed();
    expect(bytes.length).toBe(4_125);
    expect(hex(bytes.subarray(0, 13))).toBe("01a0a1a2a3a4a5a6a7a8a9aaab");
    expect(hex(await web.crypto.sha256(bytes))).toBe(
      "a66644c34f84886f2dc6b75f587c160278cb319f112c1d6030253ae038bb5a43",
    );
    expect(await openFile(web, keys, FILE, bytes)).toEqual({ kind: "ok", text: TEXT });
    expect([pad(new Uint8Array(4_092)).length, pad(new Uint8Array(4_093)).length]).toEqual([4_096, 8_192]);
    expect(unpad(pad(new Uint8Array([1, 2, 3])))).toEqual(new Uint8Array([1, 2, 3]));
    expect(isSealedFileLength(29 + 4_096)).toBe(true);
    expect(isSealedFileLength(29 + 4_095)).toBe(false);
  });

  it("isolates by space, device, name, key and refuses tampered bytes, bad versions or malformed inner payloads", async () => {
    const bytes = await sealed();
    const other = await keysOf(web, counting(0x11, 32));
    for (const ref of [{ ...FILE, space: "space-2" }, { ...FILE, device: "d0abc123def46" }, MONTH]) {
      expect(await openFile(web, keys, ref, bytes)).toEqual({ kind: "failed", reason: "auth" });
    }
    expect(await openFile(web, other, FILE, bytes)).toEqual({ kind: "failed", reason: "auth" });
    for (const at of [1, 13, 2_000, bytes.length - 1]) {
      const changed = bytes.slice();
      changed[at]! ^= 0x80;
      expect(await openFile(web, keys, FILE, changed)).toEqual({ kind: "failed", reason: "auth" });
    }
    const badVer = bytes.slice();
    badVer[0] = 2;
    expect(await openFile(web, keys, FILE, badVer)).toEqual({ kind: "failed", reason: "version" });
    expect(await openFile(web, keys, FILE, bytes.subarray(0, 4_096))).toEqual({ kind: "failed", reason: "format" });
    expect(
      await openFile(
        web,
        keys,
        FILE,
        await sealBox(web, keys.file, pad(storedGzip(new Uint8Array([0xc3, 0x28]))), aad()),
      ),
    ).toEqual({ kind: "failed", reason: "text" });
    expect(await sealFile(web, keys, { ...FILE, device: "d1/state.json" }, TEXT)).toEqual({
      kind: "invalid",
      part: "device",
    });
  });

  it("refuses a decompression bomb before calling platform.gunzip", async () => {
    const bomb = new Uint8Array(gzipSync(new Uint8Array(8 * 1024 * 1024)));
    const platform = { ...web, gunzip: () => Promise.reject(new Error("should not inflate bomb")) };
    expect(await gunzipFile(platform, bomb, 64 * 1024)).toEqual({ kind: "failed", reason: "too-large" });
  });
});
