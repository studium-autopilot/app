/**
 * A strict DER reader for what App Attest's and Android key attestation's certificates hold: one TLV at a time, definite lengths
 * in their shortest form, every length inside its parent. Enough for X.509 (`certificate.ts`) and Android's KeyDescription
 * (`keyDescription.ts`, whose tags go up to `[724]`); it builds nothing and allocates only views.
 */
import { isIsoDate, isoFromParts, toDayNumber } from "@studium-autopilot/core";

export interface Tlv {
  /**
   * The identifier: for a tag number below 31 its one octet (class, constructed bit, number); for a higher one (KeyMint's
   * `[704]` is `BF 85 40`) the first octet times 2^24 plus the number, as `contextTag` gives it.
   */
  tag: number;
  /** The whole element, header included. */
  raw: Uint8Array;
  /** The contents. */
  value: Uint8Array;
}

export const TAG = {
  integer: 0x02,
  bitString: 0x03,
  octetString: 0x04,
  oid: 0x06,
  enumerated: 0x0a,
  utcTime: 0x17,
  generalizedTime: 0x18,
  sequence: 0x30,
  set: 0x31,
  boolean: 0x01,
} as const;

const HIGH = 0x1f;
/** `[n]`'s identifier with a high tag number: context-specific, constructed (0xBF), then the number. */
const HIGH_CONTEXT = 0xbf * 0x0100_0000;

/** A context-specific tag `[n]`, constructed, as `readTlv` reports it. */
export const contextTag = (n: number): number => (n < HIGH ? 0xa0 | n : HIGH_CONTEXT + n);

/** The `n` of a context-specific constructed `[n]`, else null. */
export const contextNumber = (tag: number): number | null =>
  tag >= HIGH_CONTEXT && tag < HIGH_CONTEXT + 0x0100_0000
    ? tag - HIGH_CONTEXT
    : (tag & 0xe0) === 0xa0 && (tag & HIGH) !== HIGH
      ? tag & HIGH
      : null;

export class DerError extends Error {}

/** The element at `offset` of `bytes`. */
export function readTlv(bytes: Uint8Array, offset = 0): Tlv {
  const first = bytes[offset];
  if (first === undefined) throw new DerError("tag");
  let at = offset + 1;
  let tag = first;
  if ((first & HIGH) === HIGH) {
    // Base 128, at most 3 octets (numbers below 2^21), no leading zero group, and only for numbers past 30.
    let number = 0;
    for (let count = 0; ; count++) {
      const byte = bytes[at++];
      if (byte === undefined || count === 3 || (count === 0 && byte === 0x80)) throw new DerError("tag");
      number = number * 128 + (byte & 0x7f);
      if (!(byte & 0x80)) break;
    }
    if (number < HIGH) throw new DerError("tag");
    tag = first * 0x0100_0000 + number;
  }
  const lengthAt = at;
  const lead = bytes[at++];
  if (lead === undefined) throw new DerError("length");
  let length = lead;
  if (lead & 0x80) {
    const count = lead & 0x7f;
    if (count === 0 || count > 3) throw new DerError("length");
    length = 0;
    for (let i = 0; i < count; i++) {
      const byte = bytes[at++];
      if (byte === undefined) throw new DerError("length");
      length = length * 256 + byte;
    }
    // DER: the long form only past 127, and no leading zero octet.
    if (length < 0x80 || bytes[lengthAt + 1] === 0) throw new DerError("length");
  }
  if (at + length > bytes.length) throw new DerError("overrun");
  return { tag, raw: bytes.subarray(offset, at + length), value: bytes.subarray(at, at + length) };
}

/** The children of a constructed element, in order; their lengths must fill it exactly. */
export function children(parent: Tlv): Tlv[] {
  const out: Tlv[] = [];
  let at = 0;
  while (at < parent.value.length) {
    const child = readTlv(parent.value, at);
    out.push(child);
    at += child.raw.length;
  }
  return out;
}

/** The element itself, checked to carry `tag`. */
export function expect(element: Tlv | undefined, tag: number): Tlv {
  if (!element || element.tag !== tag) throw new DerError(`expected tag ${tag}`);
  return element;
}

/** One whole DER value: nothing may follow it. */
export function readWhole(bytes: Uint8Array): Tlv {
  const element = readTlv(bytes);
  if (element.raw.length !== bytes.length) throw new DerError("trailing");
  return element;
}

/** An OBJECT IDENTIFIER's dotted form. */
export function oidOf(element: Tlv): string {
  const bytes = expect(element, TAG.oid).value;
  if (bytes.length === 0) throw new DerError("oid");
  const parts: number[] = [];
  let value = 0;
  let start = true;
  for (const byte of bytes) {
    // A subidentifier in its shortest form: a leading 0x80 adds nothing, and lets two encodings name one OID.
    if (start && byte === 0x80) throw new DerError("oid");
    start = !(byte & 0x80);
    value = value * 128 + (byte & 0x7f);
    if (value > Number.MAX_SAFE_INTEGER / 128) throw new DerError("oid");
    if (!(byte & 0x80)) {
      parts.push(value);
      value = 0;
    }
  }
  if (bytes[bytes.length - 1]! & 0x80) throw new DerError("oid");
  const head = parts.shift() as number;
  const first = head < 40 ? 0 : head < 80 ? 1 : 2;
  return [first, head - first * 40, ...parts].join(".");
}

/** A BIT STRING's bits, which must fill whole octets (keys and signatures do). */
export function bitStringBytes(element: Tlv): Uint8Array {
  const bytes = expect(element, TAG.bitString).value;
  if (bytes[0] !== 0) throw new DerError("unused bits");
  return bytes.subarray(1);
}

/**
 * A non-negative INTEGER (or, with `tag`, ENUMERATED) of up to 7 octets: versions, levels, dates in ms. A leading zero octet is
 * read, not refused: KeyDescription is written by each device's own KeyMint, and Google's verifier reads it the same way.
 */
export function smallInt(element: Tlv | undefined, tag: number = TAG.integer): number {
  const bytes = expect(element, tag).value;
  if (bytes.length === 0 || bytes.length > 7 || bytes[0]! & 0x80) throw new DerError("integer");
  let value = 0;
  for (const byte of bytes) value = value * 256 + byte;
  return value;
}

/** A DER BOOLEAN: one octet, 0x00 or 0xFF. */
export function booleanOf(element: Tlv | undefined): boolean {
  const bytes = expect(element, TAG.boolean).value;
  if (bytes.length !== 1 || (bytes[0] !== 0 && bytes[0] !== 0xff)) throw new DerError("boolean");
  return bytes[0] === 0xff;
}

/**
 * A certificate's serial as Google's attestation status list keys it: lowercase hex, leading zeros stripped. A negative serial is
 * refused, and one past 64 octets (RFC 5280 allows 20; some device CAs write more).
 */
export function serialHex(element: Tlv | undefined): string {
  const bytes = expect(element, TAG.integer).value;
  if (bytes.length === 0 || bytes.length > 64 || bytes[0]! & 0x80) throw new DerError("serial");
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .replace(/^0+/, "");
  return hex === "" ? "0" : hex;
}

/** UTCTime (YYMMDDHHMMSSZ, years 1950–2049) or GeneralizedTime (YYYYMMDDHHMMSSZ) as ms since 1970. */
export function timeOf(element: Tlv): number {
  const text = String.fromCharCode(...element.value);
  const match =
    element.tag === TAG.utcTime
      ? /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/.exec(text)
      : element.tag === TAG.generalizedTime
        ? /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/.exec(text)
        : null;
  if (!match) throw new DerError("time");
  const [, y, mo, d, h, mi, s] = match.map(Number) as [number, number, number, number, number, number, number];
  const year = element.tag === TAG.utcTime ? (y < 50 ? 2000 + y : 1900 + y) : y;
  const date = isoFromParts(year, mo, d);
  if (!isIsoDate(date) || h > 23 || mi > 59 || s > 59) throw new DerError("time");
  return toDayNumber(date) * 86_400_000 + ((h * 60 + mi) * 60 + s) * 1000;
}

/**
 * An ECDSA signature (DER SEQUENCE of r and s) as WebCrypto wants it: r and s, each left-padded to `size` octets. A value longer
 * than the curve allows is refused.
 */
export function rawSignature(der: Uint8Array, size: number): Uint8Array {
  const [r, s, extra] = children(expect(readWhole(der), TAG.sequence));
  if (extra) throw new DerError("signature");
  const out = new Uint8Array(size * 2);
  [r, s].forEach((part, index) => {
    let value = expect(part, TAG.integer).value;
    // A positive INTEGER in its shortest form: no sign bit, and a leading zero only before a byte with the high bit set.
    if (value.length === 0 || value[0]! & 0x80 || (value.length > 1 && value[0] === 0 && !(value[1]! & 0x80)))
      throw new DerError("signature");
    if (value[0] === 0) value = value.subarray(1);
    if (value.length > size) throw new DerError("signature");
    out.set(value, index * size + size - value.length);
  });
  return out;
}
