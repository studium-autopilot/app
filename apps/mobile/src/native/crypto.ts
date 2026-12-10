/** SHA-256 and randomness from expo-crypto (CommonCrypto / SecRandom on iOS). */
import { CryptoDigestAlgorithm, digest, getRandomValues } from "expo-crypto";

export function toHex(buffer: ArrayBuffer): string {
  let out = "";
  for (const byte of new Uint8Array(buffer)) out += byte.toString(16).padStart(2, "0");
  return out;
}

export async function sha256(bytes: Uint8Array): Promise<string> {
  return toHex(await digest(CryptoDigestAlgorithm.SHA256, bytes as Uint8Array<ArrayBuffer>));
}

/** A number in [0, 1) from the system's secure generator, for note ids and other ids that must not collide across devices. */
export function secureRandom(): number {
  const values = getRandomValues(new Uint32Array(1));
  return (values[0] as number) / 0x1_0000_0000;
}
