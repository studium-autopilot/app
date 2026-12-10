/**
 * Inner plaintexts no device seals, for the verdict tests in `agreement.test.ts`: each one sealed and then opened on every
 * platform must give one result. P3 are the padded length's cases and P4 what the gzip and its text hold, as R1's verifier
 * probed them, with their neighbours.
 */
import type { FileFailure } from "../envelope";
import { BitWriter, gzipAround } from "./deflate";
import { storedGzip } from "./platforms";

export interface FileProbe {
  name: string;
  /** What `unpad` reads: the 4-byte length, the bytes, zeros to the 4 KiB step. */
  padded: Uint8Array;
  expected: "ok" | FileFailure;
}

const utf8 = (text: string) => new TextEncoder().encode(text);
const join = (...parts: Uint8Array[]) => Uint8Array.from(parts.flatMap((part) => [...part]));

/** `bytes` behind a length field that says `length`, zeros up to the 4 KiB step after `bytes`. */
function padded(bytes: Uint8Array, length = bytes.length): Uint8Array {
  const out = new Uint8Array(Math.ceil((4 + bytes.length) / 4_096) * 4_096);
  new DataView(out.buffer).setUint32(0, length, false);
  out.set(bytes, 4);
  return out;
}

const JSON_TEXT = '{"v":1,"rows":[]}';

export function fileProbes(): FileProbe[] {
  const gzip = storedGzip(utf8(JSON_TEXT));
  const trailer = gzip.subarray(gzip.length - 8);
  const withTrailer = (change: (view: DataView) => void) => {
    const copy = gzip.slice();
    change(new DataView(copy.buffer, copy.length - 8));
    return copy;
  };
  const named = join(Uint8Array.from([0x1f, 0x8b, 8, 8, 0, 0, 0, 0, 0, 0xff]), utf8("x\0"), gzip.subarray(10));
  const tooFar = gzipAround(new BitWriter().put(1, 1).put(1, 2).fixed(257).code(0, 5).fixed(256).bytesOut(), utf8("aaa"));
  const text = (bytes: number[]) => padded(storedGzip(Uint8Array.from(bytes)));
  return [
    { name: "P3 length exact", padded: padded(gzip), expected: "ok" },
    { name: "P3 length one byte into the padding", padded: padded(gzip, gzip.length + 1), expected: "gzip" },
    { name: "P3 length two bytes into the padding", padded: padded(gzip, gzip.length + 2), expected: "gzip" },
    { name: "P3 length eight bytes into the padding", padded: padded(gzip, gzip.length + 8), expected: "gzip" },
    { name: "P3 length cuts the last gzip byte", padded: padded(gzip.subarray(0, -1)), expected: "gzip" },
    { name: "P3 length cuts the whole trailer", padded: padded(gzip.subarray(0, -8)), expected: "gzip" },
    { name: "P3 length 0", padded: padded(new Uint8Array(0)), expected: "gzip" },
    { name: "P3 length past the 4 KiB step", padded: padded(gzip, 4_093), expected: "padding" },
    { name: "P4 a zero byte after the gzip", padded: padded(join(gzip, Uint8Array.of(0))), expected: "gzip" },
    { name: "P4 a junk byte after the gzip", padded: padded(join(gzip, Uint8Array.of(0x41))), expected: "gzip" },
    { name: "P4 a copy of its own trailer after the gzip", padded: padded(join(gzip, trailer)), expected: "gzip" },
    { name: "P4 two members", padded: padded(join(storedGzip(utf8('{"a":1}')), storedGzip(utf8('{"b":2}')))), expected: "gzip" },
    { name: "P4 an empty member, then the member", padded: padded(join(storedGzip(new Uint8Array(0)), gzip)), expected: "gzip" },
    { name: "P4 the member, then an empty member", padded: padded(join(gzip, storedGzip(new Uint8Array(0)))), expected: "gzip" },
    { name: "P4 a wrong CRC-32", padded: padded(withTrailer((view) => view.setUint32(0, view.getUint32(0, true) ^ 1, true))), expected: "gzip" },
    { name: "P4 a wrong length in the trailer", padded: padded(withTrailer((view) => view.setUint32(4, JSON_TEXT.length + 1, true))), expected: "gzip" },
    { name: "P4 a file name in the header (no sender writes one)", padded: padded(named), expected: "gzip" },
    { name: "P4 raw deflate without the gzip header", padded: padded(gzip.subarray(10, -8)), expected: "gzip" },
    { name: "P4 a distance before any output", padded: padded(tooFar), expected: "gzip" },
    { name: "P4 malformed UTF-8 (C3 28)", padded: text([0x7b, 0xc3, 0x28, 0x7d]), expected: "text" },
    { name: "P4 an encoded surrogate (ED A0 80)", padded: text([0x22, 0xed, 0xa0, 0x80, 0x22]), expected: "text" },
    { name: "P4 an overlong slash (C0 AF)", padded: text([0x22, 0xc0, 0xaf, 0x22]), expected: "text" },
    { name: "P4 UTF-8 cut at the end (E2 82)", padded: text([0x22, 0xe2, 0x82]), expected: "text" },
    { name: "P4 a leading byte-order mark", padded: text([0xef, 0xbb, 0xbf, ...utf8(JSON_TEXT)]), expected: "text" },
    { name: "P4 a well-formed U+FFFD", padded: text([0x22, 0xef, 0xbf, 0xbd, 0x22]), expected: "ok" },
  ];
}

/** Label plaintexts no device seals: the label's bytes, zeros to 32. Each must fail as `format` everywhere. */
export function labelProbes(): { name: string; plain: Uint8Array }[] {
  const label = (bytes: number[]) => Uint8Array.from([...bytes, ...new Uint8Array(32 - bytes.length)]);
  return [
    { name: "P4 a malformed label (i C3 28)", plain: label([0x69, 0xc3, 0x28]) },
    { name: "P4 a label with an encoded surrogate", plain: label([0x69, 0xed, 0xa0, 0x80]) },
    { name: "P4 a label cut inside a character", plain: label([0x69, 0x50, 0x61, 0x64, 0xc3]) },
    { name: "P4 a label behind a byte-order mark", plain: label([0xef, 0xbb, 0xbf, ...utf8("iPad")]) },
  ];
}
