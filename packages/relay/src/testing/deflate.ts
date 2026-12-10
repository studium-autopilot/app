/**
 * Hand-made deflate streams and gzip members for the tests: the malformed ones no compressor makes, bit for bit as RFC 1951
 * packs them (numbers lowest bit first, Huffman codes highest bit first).
 */
import { crc32 } from "../crc32";

export class BitWriter {
  private readonly bytes: number[] = [];
  private at = 0;

  private push(bit: number): void {
    if (this.at % 8 === 0) this.bytes.push(0);
    this.bytes[this.bytes.length - 1] = (this.bytes[this.bytes.length - 1] as number) | (bit << this.at % 8);
    this.at++;
  }

  /** `value` in `count` bits, lowest first: header fields and extra bits. */
  put(value: number, count: number): this {
    for (let i = 0; i < count; i++) this.push((value >>> i) & 1);
    return this;
  }

  /** A Huffman code of `length` bits, highest first. */
  code(value: number, length: number): this {
    for (let i = length - 1; i >= 0; i--) this.push((value >>> i) & 1);
    return this;
  }

  /** A symbol of the fixed literal/length code (§3.2.6). */
  fixed(symbol: number): this {
    if (symbol < 144) return this.code(0x30 + symbol, 8);
    if (symbol < 256) return this.code(0x190 + symbol - 144, 9);
    if (symbol < 280) return this.code(symbol - 256, 7);
    return this.code(0xc0 + symbol - 280, 8);
  }

  bytesOut(): Uint8Array {
    return Uint8Array.from(this.bytes);
  }
}

/** A gzip member around a raw deflate stream: the plain 10-byte header, the deflate, the trailer of `plain`. */
export function gzipAround(deflate: Uint8Array, plain: Uint8Array): Uint8Array {
  const out = new Uint8Array(10 + deflate.length + 8);
  out.set([0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 0xff]);
  out.set(deflate, 10);
  const view = new DataView(out.buffer);
  view.setUint32(10 + deflate.length, crc32(plain), true);
  view.setUint32(14 + deflate.length, plain.length >>> 0, true);
  return out;
}

/** The fixed-code block (final) holding `symbols` then the end of block. */
export const fixedBlock = (...symbols: number[]): Uint8Array => {
  const bits = new BitWriter().put(1, 1).put(1, 2);
  for (const symbol of symbols) bits.fixed(symbol);
  return bits.fixed(256).bytesOut();
};
