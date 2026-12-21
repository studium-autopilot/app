/**
 * Where a deflate stream (RFC 1951) ends, found by walking its blocks without keeping their output. The devices' inflaters
 * accept different streams: fflate (iOS, Android) reads past much of what zlib (WebCrypto's platform) refuses. This walk
 * refuses everything zlib's inflate refuses, so a stream it accepts inflates alike on every device (`gzip.ts`). Its cost is one
 * pass over the compressed bits: a back-reference is counted, never copied, so a bomb costs no more than its own bytes.
 */
const MAX_BITS = 15;
const LENGTH_BASE = [
  3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258,
];
const LENGTH_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DISTANCE_BASE = [
  1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145,
  8193, 12289, 16385, 24577,
];
const DISTANCE_EXTRA = [
  0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13,
];
/** The order a dynamic block lists the code lengths' own code lengths in (§3.2.7). */
const CODE_LENGTH_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
const END_OF_BLOCK = 256;

/** Thrown inside the walk only; `deflateEnd` turns it into null. */
class Malformed extends Error {}
/** Thrown inside the walk only, once the output passed the most asked for; `deflateEnd` answers `TOO_LARGE`. */
class Oversized extends Error {}

/** `deflateEnd`'s answer for a stream whose output would pass `maxBytes`: it stopped there, without walking the rest. */
export const TOO_LARGE = "too-large";

class BitReader {
  private at = 0;
  constructor(
    private readonly data: Uint8Array,
    start: number,
  ) {
    this.at = start * 8;
  }

  bit(): number {
    const byte = this.data[this.at >>> 3];
    if (byte === undefined) throw new Malformed();
    const value = (byte >>> (this.at & 7)) & 1;
    this.at++;
    return value;
  }

  /** `count` bits, the first one lowest, as deflate packs numbers. */
  bits(count: number): number {
    let value = 0;
    for (let i = 0; i < count; i++) value |= this.bit() << i;
    return value;
  }

  /** On to the next byte boundary; returns that byte's index. */
  alignedByte(): number {
    this.at = Math.ceil(this.at / 8) * 8;
    return this.at >>> 3;
  }

  skipBytes(count: number): void {
    if ((this.at >>> 3) + count > this.data.length) throw new Malformed();
    this.at += count * 8;
  }

  /** The index of the byte after the last bit read. */
  end(): number {
    return Math.ceil(this.at / 8);
  }
}

/** A canonical Huffman code (§3.2.2): how many codes each length has, and the symbols in code order. */
interface Code {
  counts: Uint16Array;
  symbols: Uint16Array;
}

function canonical(lengths: readonly number[]): Code {
  const counts = new Uint16Array(MAX_BITS + 1);
  for (const length of lengths) counts[length] = (counts[length] as number) + 1;
  const offsets = new Uint16Array(MAX_BITS + 2);
  for (let length = 1; length <= MAX_BITS; length++)
    offsets[length + 1] = (offsets[length] as number) + (counts[length] as number);
  const symbols = new Uint16Array(lengths.length);
  lengths.forEach((length, symbol) => {
    if (length === 0) return;
    const at = offsets[length] as number;
    symbols[at] = symbol;
    offsets[length] = at + 1;
  });
  return { counts, symbols };
}

/**
 * A code a dynamic block sends, under zlib's rules (`inflate_table`): no code at all is allowed (decoding from it fails), an
 * over-subscribed one never, an incomplete one only for literals and distances and only as one code of length 1.
 */
function sentCode(lengths: readonly number[], kind: "code lengths" | "symbols"): Code {
  const code = canonical(lengths);
  let longest = MAX_BITS;
  while (longest > 0 && code.counts[longest] === 0) longest--;
  if (longest === 0) return code;
  let left = 1;
  for (let length = 1; length <= MAX_BITS; length++) {
    left = left * 2 - (code.counts[length] as number);
    if (left < 0) throw new Malformed();
  }
  if (left > 0 && (kind === "code lengths" || longest !== 1)) throw new Malformed();
  return code;
}

function decode(reader: BitReader, code: Code): number {
  let value = 0;
  let first = 0;
  let index = 0;
  for (let length = 1; length <= MAX_BITS; length++) {
    value |= reader.bit();
    const count = code.counts[length] as number;
    if (value - first < count) return code.symbols[index + value - first] as number;
    index += count;
    first = (first + count) * 2;
    value *= 2;
  }
  // A bit pattern no symbol has: an incomplete code's gap, or no code at all.
  throw new Malformed();
}

/** §3.2.6: 0–143 eight bits, 144–255 nine, 256–279 seven, 280–287 eight; 30 distance codes of five bits (30 and 31 unused). */
const FIXED = {
  literals: canonical(
    Array.from({ length: 288 }, (_, symbol) => (symbol < 144 ? 8 : symbol < 256 ? 9 : symbol < 280 ? 7 : 8)),
  ),
  distances: canonical(new Array<number>(30).fill(5)),
};

function dynamicCodes(reader: BitReader): { literals: Code; distances: Code } {
  const literalCount = reader.bits(5) + 257;
  const distanceCount = reader.bits(5) + 1;
  const lengthCount = reader.bits(4) + 4;
  if (literalCount > 286 || distanceCount > 30) throw new Malformed();
  const codeLengths = new Array<number>(19).fill(0);
  for (let i = 0; i < lengthCount; i++) codeLengths[CODE_LENGTH_ORDER[i] as number] = reader.bits(3);
  const lengthCode = sentCode(codeLengths, "code lengths");
  const lengths: number[] = [];
  while (lengths.length < literalCount + distanceCount) {
    const symbol = decode(reader, lengthCode);
    if (symbol < 16) {
      lengths.push(symbol);
      continue;
    }
    if (symbol === 16 && lengths.length === 0) throw new Malformed();
    const value = symbol === 16 ? (lengths[lengths.length - 1] as number) : 0;
    const repeat = symbol === 16 ? 3 + reader.bits(2) : symbol === 17 ? 3 + reader.bits(3) : 11 + reader.bits(7);
    if (lengths.length + repeat > literalCount + distanceCount) throw new Malformed();
    for (let i = 0; i < repeat; i++) lengths.push(value);
  }
  if (lengths[END_OF_BLOCK] === 0) throw new Malformed();
  return {
    literals: sentCode(lengths.slice(0, literalCount), "symbols"),
    distances: sentCode(lengths.slice(literalCount), "symbols"),
  };
}

/** Walks one Huffman-coded block; returns the output count after it. */
function codedBlock(
  reader: BitReader,
  codes: { literals: Code; distances: Code },
  before: number,
  maxBytes: number,
): number {
  let produced = before;
  for (;;) {
    if (produced > maxBytes) throw new Oversized();
    const symbol = decode(reader, codes.literals);
    if (symbol < END_OF_BLOCK) produced++;
    else if (symbol === END_OF_BLOCK) return produced;
    else {
      const lengthIndex = symbol - 257;
      if (lengthIndex >= LENGTH_BASE.length) throw new Malformed();
      const length = (LENGTH_BASE[lengthIndex] as number) + reader.bits(LENGTH_EXTRA[lengthIndex] as number);
      const distanceIndex = decode(reader, codes.distances);
      if (distanceIndex >= DISTANCE_BASE.length) throw new Malformed();
      const distance = (DISTANCE_BASE[distanceIndex] as number) + reader.bits(DISTANCE_EXTRA[distanceIndex] as number);
      if (distance > produced) throw new Malformed();
      produced += length;
    }
  }
}

function storedBlock(reader: BitReader, data: Uint8Array, before: number): number {
  const at = reader.alignedByte();
  if (at + 4 > data.length) throw new Malformed();
  const length = (data[at] as number) | ((data[at + 1] as number) << 8);
  const check = (data[at + 2] as number) | ((data[at + 3] as number) << 8);
  if (length !== (~check & 0xffff)) throw new Malformed();
  reader.skipBytes(4 + length);
  return before + length;
}

/**
 * The index of the byte after the deflate stream that starts at `start`, or null when no zlib would inflate it. With `maxBytes`,
 * `TOO_LARGE` as soon as its output would pass that: a bomb is refused within the bits that reach the limit, before any inflater
 * runs.
 */
export function deflateEnd(
  data: Uint8Array,
  start: number,
  maxBytes = Number.POSITIVE_INFINITY,
): number | null | typeof TOO_LARGE {
  const reader = new BitReader(data, start);
  try {
    let produced = 0;
    for (let last = 0; last === 0;) {
      last = reader.bit();
      const type = reader.bits(2);
      if (type === 0) produced = storedBlock(reader, data, produced);
      else if (type === 1) produced = codedBlock(reader, FIXED, produced, maxBytes);
      else if (type === 2) produced = codedBlock(reader, dynamicCodes(reader), produced, maxBytes);
      else throw new Malformed();
      if (produced > maxBytes) throw new Oversized();
    }
    return reader.end();
  } catch (error) {
    if (error instanceof Malformed) return null;
    if (error instanceof Oversized) return TOO_LARGE;
    throw error;
  }
}
