/**
 * The pairing code the app shows (`K7QM-4XPA-9R`): 10 Crockford base32 characters, 50 random bits, single use, 10 minutes. It is
 * read leniently (case, dashes and spaces, O for 0, I and L for 1). The store keeps only HMAC(pepper, code), and K waits wrapped
 * under the pepper and the code: 50 bits are few enough to search, so a dump of the store without the pepper must not do.
 */
import { base64url, concatBytes } from "./bytes";
import type { Platform } from "./crypto";

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const LENGTH = 10;

export function newPairingCode(platform: Platform): string {
  let buffer = 0;
  let bits = 0;
  let code = "";
  for (const byte of platform.crypto.randomBytes(7)) {
    buffer = ((buffer << 8) | byte) & 0xffff;
    bits += 8;
    while (bits >= 5 && code.length < LENGTH) {
      bits -= 5;
      code += ALPHABET.charAt((buffer >> bits) & 31);
    }
  }
  return code;
}

/** "K7QM-4XPA-9R", as the app shows it. */
export const formatPairingCode = (code: string): string => `${code.slice(0, 4)}-${code.slice(4, 8)}-${code.slice(8)}`;

/** The code in its one spelling, or null when it can't be one. */
export function readPairingCode(input: unknown): string | null {
  if (typeof input !== "string" || input.length > 40) return null;
  const code = input.toUpperCase().replace(/[\s-]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  return code.length === LENGTH && [...code].every((char) => ALPHABET.includes(char)) ? code : null;
}

/** The store's key for a pairing code. */
export async function pairingLookup(platform: Platform, pepper: Uint8Array, code: string): Promise<string> {
  return base64url(await platform.crypto.hmacSha256(pepper, platform.utf8Encode(`pairing:${code}`)));
}

/** What K is wrapped under while the code waits: pepper and code together. */
export const pairingSecret = (platform: Platform, pepper: Uint8Array, code: string): Uint8Array =>
  concatBytes(pepper, platform.utf8Encode(code));
