/**
 * A strict reader for the CBOR an App Attest attestation object is (RFC 8949): unsigned integers, byte and text strings, arrays
 * and maps with text keys, all of definite length, nested at most four deep. Anything else (floats, tags, negative numbers,
 * indefinite lengths, a duplicate key, bytes after the value) is refused: the object is the device's word and is read once.
 */

export type CborValue = number | Uint8Array | string | readonly CborValue[] | ReadonlyMap<string, CborValue>;

export class CborError extends Error {}

const MAX_DEPTH = 4;
const MAX_ITEMS = 64;

/** The one value `bytes` hold. */
export function readCbor(bytes: Uint8Array, utf8Decode: (bytes: Uint8Array) => string): CborValue {
  let at = 0;

  const argument = (info: number): number => {
    if (info < 24) return info;
    const size = info === 24 ? 1 : info === 25 ? 2 : info === 26 ? 4 : 0;
    if (size === 0 || at + size > bytes.length) throw new CborError("length");
    let value = 0;
    for (let i = 0; i < size; i++) value = value * 256 + (bytes[at++] as number);
    // Shortest form only, so one object has one encoding.
    if ((size === 1 && value < 24) || (size === 2 && value < 0x100) || (size === 4 && value < 0x10000))
      throw new CborError("not shortest");
    return value;
  };

  const take = (length: number): Uint8Array => {
    if (at + length > bytes.length) throw new CborError("overrun");
    const out = bytes.subarray(at, at + length);
    at += length;
    return out;
  };

  const item = (depth: number): CborValue => {
    if (depth > MAX_DEPTH) throw new CborError("depth");
    const head = bytes[at++];
    if (head === undefined) throw new CborError("end");
    const major = head >> 5;
    const value = argument(head & 0x1f);
    switch (major) {
      case 0:
        return value;
      case 2:
        return take(value);
      case 3:
        return utf8Decode(take(value));
      case 4: {
        if (value > MAX_ITEMS) throw new CborError("items");
        return Array.from({ length: value }, () => item(depth + 1));
      }
      case 5: {
        if (value > MAX_ITEMS) throw new CborError("items");
        const map = new Map<string, CborValue>();
        for (let i = 0; i < value; i++) {
          const key = item(depth + 1);
          if (typeof key !== "string" || map.has(key)) throw new CborError("key");
          map.set(key, item(depth + 1));
        }
        return map;
      }
      default:
        throw new CborError("type");
    }
  };

  const value = item(0);
  if (at !== bytes.length) throw new CborError("trailing");
  return value;
}

export const isMap = (value: CborValue | undefined): value is ReadonlyMap<string, CborValue> => value instanceof Map;
export const isBytes = (value: CborValue | undefined): value is Uint8Array => value instanceof Uint8Array;
