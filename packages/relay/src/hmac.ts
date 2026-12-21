/**
 * HMAC-SHA256 (RFC 2104) and HKDF-SHA256 (RFC 5869) on the platform's SHA-256, since expo-crypto offers neither. Byte for byte
 * what WebCrypto computes (`hmac.test.ts` holds the RFC 4231 and 5869 vectors, `relayAgreement.test.ts` both platforms).
 */
import type { RelayCrypto } from "./platform";

const BLOCK = 64;
const HASH = 32;

type Sha256 = Pick<RelayCrypto, "sha256">;

export async function hmacSha256(crypto: Sha256, key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const block = new Uint8Array(BLOCK);
  block.set(key.length > BLOCK ? await crypto.sha256(key) : key);
  const inner = new Uint8Array(BLOCK + data.length);
  const outer = new Uint8Array(BLOCK + HASH);
  for (let i = 0; i < BLOCK; i++) {
    inner[i] = (block[i] as number) ^ 0x36;
    outer[i] = (block[i] as number) ^ 0x5c;
  }
  inner.set(data, BLOCK);
  outer.set(await crypto.sha256(inner), BLOCK);
  return crypto.sha256(outer);
}

/** Extract, then expand to `length` bytes (at most 255 × 32). An empty salt is the RFC's 32 zero bytes, as HMAC pads it. */
export async function hkdfSha256(
  crypto: Sha256,
  secret: Uint8Array,
  salt: Uint8Array,
  info: Uint8Array,
  length: number,
): Promise<Uint8Array> {
  if (!Number.isInteger(length) || length < 1 || length > 255 * HASH)
    throw new RangeError("HKDF-SHA256 makes 1 to 8160 bytes.");
  const prk = await hmacSha256(crypto, salt, secret);
  const out = new Uint8Array(length);
  let previous: Uint8Array = new Uint8Array(0);
  for (let counter = 1, at = 0; at < length; counter++) {
    const input = new Uint8Array(previous.length + info.length + 1);
    input.set(previous);
    input.set(info, previous.length);
    input[input.length - 1] = counter;
    previous = await hmacSha256(crypto, prk, input);
    out.set(previous.subarray(0, Math.min(HASH, length - at)), at);
    at += HASH;
  }
  return out;
}
