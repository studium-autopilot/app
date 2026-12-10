import { describe, expect, it } from "vitest";
import { openFile, sealFile } from "./envelope";
import { PAD_BLOCK, pad, unpad } from "./padding";
import { FILE, golden, keysOf } from "./testing/fixtures";
import { hex, webRelayPlatform as web } from "./testing/platforms";

describe("padding to 4 KiB boundaries", () => {
  it("padding to 4 KiB boundaries, including exact multiples: a length that ends on a step gets no padding", () => {
    const sizes: [number, number][] = [
      [0, 4_096],
      [1, 4_096],
      [4_091, 4_096],
      [4_092, 4_096],
      [4_093, 8_192],
      [8_188, 8_192],
      [8_189, 12_288],
    ];
    for (const [length, padded] of sizes) {
      const data = new Uint8Array(length).fill(0xee);
      const out = pad(data);
      expect(out.length, `length ${length}`).toBe(padded);
      expect(hex(out.subarray(0, 4))).toBe(length.toString(16).padStart(8, "0"));
      expect(out.subarray(4 + length).every((byte) => byte === 0)).toBe(true);
      expect(unpad(out)).toEqual(data);
    }
  });

  it("padding to 4 KiB boundaries, including exact multiples, through the envelope: 29 bytes around whole blocks", async () => {
    const keys = await keysOf(web);
    // A stored gzip is the text plus 23 bytes: 4,069 bytes of text and its length fill one block exactly.
    for (const [length, sealedLength] of [
      [4_069, 4_125],
      [4_070, 8_221],
      [8_165, 8_221],
    ] as const) {
      const text = "x".repeat(length);
      const sealed = await sealFile(golden(web, new Uint8Array(12)), keys, FILE, text);
      expect(sealed.kind === "sealed" && sealed.bytes.length, `text ${length}`).toBe(sealedLength);
      if (sealed.kind === "sealed") expect(await openFile(web, keys, FILE, sealed.bytes)).toEqual({ kind: "ok", text });
    }
  });

  it("accepts only the one padded form: whole blocks, a length inside, zeros after it, no block of padding alone", () => {
    const good = pad(new Uint8Array([1, 2, 3]));
    const nonzero = good.slice();
    nonzero[4_000] = 1;
    const pastEnd = good.slice();
    pastEnd[2] = 0x10;
    const extraBlock = new Uint8Array(2 * PAD_BLOCK);
    extraBlock.set(good);
    for (const bad of [new Uint8Array(0), good.subarray(0, 4_095), new Uint8Array([...good, 0]), nonzero, pastEnd, extraBlock]) expect(unpad(bad)).toBeNull();
    expect(unpad(good)).toEqual(new Uint8Array([1, 2, 3]));
  });
});
