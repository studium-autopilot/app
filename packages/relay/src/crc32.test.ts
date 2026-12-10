import { describe, expect, it } from "vitest";
import { crc32 } from "./crc32";
import { webRelayPlatform as web } from "./testing/platforms";

describe("CRC-32", () => {
  it("the check value of \"123456789\" and the empty input", () => {
    expect(crc32(web.utf8Encode("123456789"))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array(0))).toBe(0);
  });

  it("is what zlib writes into a gzip trailer", async () => {
    for (const text of ["", "a", '{"v":1}', "Übungsblatt ".repeat(5_000)]) {
      const plain = web.utf8Encode(text);
      const gzip = await web.gzip(plain);
      expect(new DataView(gzip.buffer, gzip.byteOffset).getUint32(gzip.length - 8, true), text.slice(0, 20)).toBe(crc32(plain));
    }
  });
});
