/**
 * What the relay's crypto needs from the device or the Worker, as one small interface. Every kind of device passes the same
 * shape: iOS and Android the app's `native/sealing.ts` (expo-crypto and fflate), Windows and the Worker WebCrypto and the web
 * streams (the connector's `webPlatform`). expo-crypto has no HMAC or HKDF, so the package builds both on `sha256`
 * (`hmac.ts`); everything else here is AES-256-GCM, gzip and UTF-8.
 */
export interface RelayCrypto {
  randomBytes(length: number): Uint8Array;
  sha256(data: Uint8Array): Promise<Uint8Array>;
  /** AES-256-GCM with a 12-byte IV; the 16-byte tag is appended to the ciphertext. */
  aesGcmEncrypt(key: Uint8Array, iv: Uint8Array, plaintext: Uint8Array, aad: Uint8Array): Promise<Uint8Array>;
  /**
   * Null when the tag doesn't verify: a wrong key, other associated data or changed bytes. A platform whose own errors can't be
   * told from that one (expo-crypto) answers null for them too, so a single null doesn't prove the bytes never open.
   */
  aesGcmDecrypt(key: Uint8Array, iv: Uint8Array, ciphertext: Uint8Array, aad: Uint8Array): Promise<Uint8Array | null>;
}

export interface RelayPlatform {
  crypto: RelayCrypto;
  gzip(data: Uint8Array): Promise<Uint8Array>;
  /**
   * Null as soon as the output passes `maxBytes`, the rest never inflated; throws on bytes that aren't gzip. Platforms differ in
   * what else they accept (trailer, members), so the package checks the gzip itself (`gzip.ts`).
   */
  gunzip(data: Uint8Array, maxBytes: number): Promise<Uint8Array | null>;
  utf8Encode(text: string): Uint8Array;
  /** May throw on malformed UTF-8 (WebCrypto's platform) or replace it with U+FFFD (Hermes); the package checks (`text.ts`). */
  utf8Decode(bytes: Uint8Array): string;
}
