import { gzipSync, inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { deflateEnd, TOO_LARGE } from "./deflate";
import { gunzipFile } from "./gzip";
import { BitWriter, fixedBlock } from "./testing/deflate";
import { counting, storedGzip, webRelayPlatform as web } from "./testing/platforms";

/** zlib's own verdict on a raw deflate stream: does it inflate (bytes after its end ignored)? */
function zlibInflates(deflate: Uint8Array): boolean {
  try {
    inflateRawSync(deflate);
    return true;
  } catch {
    return false;
  }
}

/** A deterministic sequence of 32-bit numbers (xorshift), so a fuzz failure reruns the same. */
function numbers(seed: number): () => number {
  let state = seed;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return state >>> 0;
  };
}

const deflateOf = (gzip: Uint8Array) => gzip.subarray(10, gzip.length - 8);
const STREAMS = await Promise.all(
  [
    new Uint8Array(0),
    web.utf8Encode("a"),
    web.utf8Encode('{"v":1,"rows":[["todo","t1",{"title":"Übungsblatt 3"}]]}\n'.repeat(300)),
    counting(0, 70_000),
    Uint8Array.from({ length: 20_000 }, (_, i) => (i * 7919) % 251),
    new Uint8Array(200_000).fill(0x61),
  ].map(async (plain) => ({ plain, gzip: await web.gzip(plain) })),
);

/** A dynamic block's header: the final bit, type 2, the three counts. */
const dynamic = (literals: number, distances: number, lengths: number) => new BitWriter().put(1, 1).put(2, 2).put(literals - 257, 5).put(distances - 1, 5).put(lengths - 4, 4);
const withZeros = (bits: BitWriter) => Uint8Array.from([...bits.bytesOut(), ...new Uint8Array(64)]);

describe("where a deflate stream ends", () => {
  it("finds the end of every stream zlib and the stored-block gzip make, right before the trailer", () => {
    for (const { plain, gzip } of STREAMS) {
      expect(deflateEnd(gzip, 10), `${plain.length} bytes`).toBe(gzip.length - 8);
      const stored = storedGzip(plain);
      expect(deflateEnd(stored, 10)).toBe(stored.length - 8);
    }
    // A back-reference to output that exists: "a", then 3 more at distance 1.
    const reference = new BitWriter().put(1, 1).put(1, 2).fixed(0x61).fixed(257).code(0, 5).fixed(256).bytesOut();
    expect(zlibInflates(reference)).toBe(true);
    expect(deflateEnd(reference, 0)).toBe(reference.length);
    expect(deflateEnd(fixedBlock(0x61, 0x62), 0)).toBe(fixedBlock(0x61, 0x62).length);
  });

  it("refuses what zlib refuses: block type 3, stored lengths that disagree, a distance before the output, codes 286 and 30", () => {
    const cases: [string, Uint8Array][] = [
      ["block type 3", new BitWriter().put(1, 1).put(3, 2).put(0, 13).bytesOut()],
      ["stored LEN and NLEN disagree", Uint8Array.from([0x01, 3, 0, 0xfc, 0xfe, 1, 2, 3])],
      ["stored block cut short", Uint8Array.from([0x01, 3, 0, 0xfc, 0xff, 1, 2])],
      ["a distance before any output", new BitWriter().put(1, 1).put(1, 2).fixed(257).code(0, 5).fixed(256).bytesOut()],
      ["fixed literal/length code 286", fixedBlock(0x61, 286)],
      ["fixed distance code 30", new BitWriter().put(1, 1).put(1, 2).fixed(0x61).fixed(257).code(30, 5).fixed(256).bytesOut()],
      ["no final block", Uint8Array.from([0x00, 0, 0, 0xff, 0xff])],
      ["287 literal/length codes", withZeros(dynamic(287, 1, 4))],
      ["31 distance codes", withZeros(dynamic(257, 31, 4))],
      ["an over-subscribed code-length code", withZeros(Array.from({ length: 19 }).reduce<BitWriter>((bits) => bits.put(1, 3), dynamic(257, 1, 19)))],
      ["an incomplete code-length code", withZeros(dynamic(257, 1, 4).put(0, 3).put(0, 3).put(0, 3).put(1, 3))],
      ["a repeat before any length", withZeros(dynamic(257, 1, 4).put(1, 3).put(0, 3).put(0, 3).put(1, 3).code(1, 1))],
      ["no end-of-block code", withZeros(dynamic(257, 1, 4).put(0, 3).put(0, 3).put(1, 3).put(1, 3).code(1, 1).put(127, 7).code(1, 1).put(109, 7))],
    ];
    for (const [name, deflate] of cases) {
      expect(zlibInflates(deflate), name).toBe(false);
      expect(deflateEnd(deflate, 0), name).toBeNull();
    }
  });

  it("refuses a stream cut anywhere", () => {
    const { gzip } = STREAMS[2] as { gzip: Uint8Array };
    const deflate = deflateOf(gzip);
    for (let length = 0; length < deflate.length; length++) expect(deflateEnd(deflate.subarray(0, length), 0), `${length}`).toBeNull();
  });

  it("agrees with zlib on 3,000 streams with a flipped bit or a cut: accepted exactly when zlib inflates", () => {
    const next = numbers(0x5eed);
    const verdicts = { accepted: 0, refused: 0 };
    for (let round = 0; round < 3_000; round++) {
      const { gzip } = STREAMS[round % STREAMS.length] as { gzip: Uint8Array };
      const deflate = deflateOf(gzip).slice();
      const at = next() % deflate.length;
      deflate[at] = (deflate[at] as number) ^ (1 << next() % 8);
      const probe = round % 5 === 0 ? deflate.subarray(0, next() % (deflate.length + 1)) : deflate;
      const accepted = zlibInflates(probe);
      expect(deflateEnd(probe, 0) !== null, `round ${round}, byte ${at}`).toBe(accepted);
      verdicts[accepted ? "accepted" : "refused"]++;
    }
    // Both verdicts come up often, so the agreement means something either way.
    expect(Math.min(verdicts.accepted, verdicts.refused)).toBeGreaterThan(300);
  });
});

describe("a bomb", () => {
  it("is refused by the walk at maxBytes, before the platform's gunzip runs", async () => {
    const bomb = new Uint8Array(gzipSync(new Uint8Array(8 * 1024 * 1024)));
    expect(deflateEnd(bomb, 10, 64 * 1024)).toBe(TOO_LARGE);
    expect(deflateEnd(bomb, 10)).toBe(bomb.length - 8);
    const platform = { ...web, gunzip: () => Promise.reject(new Error("the walk should have refused it")) };
    expect(await gunzipFile(platform, bomb, 64 * 1024)).toEqual({ kind: "failed", reason: "too-large" });
  });

  it("passes a stream exactly at maxBytes", () => {
    const stored = storedGzip(counting(0, 1000));
    expect(deflateEnd(stored, 10, 1000)).toBe(stored.length - 8);
    expect(deflateEnd(stored, 10, 999)).toBe(TOO_LARGE);
  });
});
