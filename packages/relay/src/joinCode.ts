/**
 * The join code C a member shows and a new device types: 20 Crockford base32 characters, 100 random bits, shown in groups of
 * five (`K7Q2M 9XH4T 3RW8B ZP6NA`). 100 bits because the server must not be able to search C offline: it sees only HKDF of C
 * (`join.ts`). Typed input is read leniently and the same on every device kind: ASCII letters in either case, `O` as 0, `I` and
 * `L` as 1, spaces and dashes anywhere ignored. Anything else, a `U` or a non-ASCII letter included, is not a code.
 */
import type { RelayPlatform } from "./platform";

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const JOIN_CODE_LENGTH = 20;
/** Longer input isn't a mistyped code. */
const MAX_INPUT = 100;
/** Whitespace, the hyphen and the dashes and minus a paste can bring. */
const IGNORED = /[\s\-‐-―−]/;
const LOOKALIKE: Readonly<Record<string, string>> = { O: "0", I: "1", L: "1" };

declare const joinCodeBrand: unique symbol;
/** A code in its one spelling: 20 characters of the alphabet, upper case. Only `newJoinCode` and `readJoinCode` make one. */
export type JoinCode = string & { readonly [joinCodeBrand]: true };

export function newJoinCode(platform: RelayPlatform): JoinCode {
  let buffer = 0;
  let bits = 0;
  let code = "";
  for (const byte of platform.crypto.randomBytes(13)) {
    buffer = ((buffer << 8) | byte) & 0xffff;
    bits += 8;
    while (bits >= 5 && code.length < JOIN_CODE_LENGTH) {
      bits -= 5;
      code += ALPHABET.charAt((buffer >> bits) & 31);
    }
  }
  return code as JoinCode;
}

/** As the app shows it: four groups of five, separated by spaces. */
export const formatJoinCode = (code: JoinCode): string => (code.match(/.{5}/g) as string[]).join(" ");

export type JoinCodeRead = { kind: "ok"; code: JoinCode } | { kind: "invalid"; reason: "character" | "length" };

export function readJoinCode(input: string): JoinCodeRead {
  if (input.length > MAX_INPUT) return { kind: "invalid", reason: "length" };
  let code = "";
  for (const char of input) {
    if (IGNORED.test(char)) continue;
    const upper = char >= "a" && char <= "z" ? String.fromCharCode(char.charCodeAt(0) - 32) : char;
    const value = LOOKALIKE[upper] ?? upper;
    if (!ALPHABET.includes(value)) return { kind: "invalid", reason: "character" };
    code += value;
  }
  return code.length === JOIN_CODE_LENGTH
    ? { kind: "ok", code: code as JoinCode }
    : { kind: "invalid", reason: "length" };
}
