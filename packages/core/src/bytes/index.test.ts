import { describe, expect, it } from "vitest";
import { concatBytes, crc32, utf8Encode } from "./index";

describe("core/bytes", () => {
  it("concatenates slices in order", () => {
    expect(concatBytes([])).toEqual(new Uint8Array(0));
    expect(concatBytes([Uint8Array.from([1, 2]), new Uint8Array(0), Uint8Array.from([3, 4, 5])])).toEqual(
      Uint8Array.from([1, 2, 3, 4, 5]),
    );
  });

  it("encodes UTF-8 including multi-byte, astral planes, and lone surrogates", () => {
    expect(utf8Encode("Prüfung € 🎓")).toEqual(
      Uint8Array.from([
        0x50, 0x72, 0xc3, 0xbc, 0x66, 0x75, 0x6e, 0x67, 0x20, 0xe2, 0x82, 0xac, 0x20, 0xf0, 0x9f, 0x8e, 0x93,
      ]),
    );
    expect(utf8Encode("\uD800")).toEqual(Uint8Array.from([0xef, 0xbf, 0xbd]));
  });

  it("computes IEEE CRC-32 check value", () => {
    expect(crc32(new Uint8Array(0))).toBe(0);
    expect(crc32(utf8Encode("123456789"))).toBe(0xcbf43926);
  });
});
