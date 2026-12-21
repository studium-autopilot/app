/**
 * What the connector needs from the platform's cryptography and codecs, as one small interface: the Worker passes WebCrypto
 * and the web streams (`webPlatform`), tests the same from Node. The scheme that uses them is in docs/connector.md.
 */
export interface ConnectorCrypto {
  randomBytes(length: number): Uint8Array;
  sha256(data: Uint8Array): Promise<Uint8Array>;
  hmacSha256(key: Uint8Array, data: Uint8Array): Promise<Uint8Array>;
  hkdfSha256(secret: Uint8Array, salt: Uint8Array, info: Uint8Array, length: number): Promise<Uint8Array>;
  /** AES-256-GCM; the tag is appended to the ciphertext. */
  aesGcmEncrypt(key: Uint8Array, iv: Uint8Array, plaintext: Uint8Array, aad: Uint8Array): Promise<Uint8Array>;
  /** Null when the tag doesn't verify: wrong key, wrong associated data or changed bytes. */
  aesGcmDecrypt(key: Uint8Array, iv: Uint8Array, ciphertext: Uint8Array, aad: Uint8Array): Promise<Uint8Array | null>;
  /**
   * ECDSA over `data` with the key in `spki` (DER SubjectPublicKeyInfo); `signature` is r ‖ s, each the curve's size. False for
   * a wrong signature and for a key that doesn't import on that curve. App Attest's certificates (`attest/`).
   */
  ecdsaVerify(
    curve: "P-256" | "P-384",
    hash: "SHA-256" | "SHA-384",
    spki: Uint8Array,
    signature: Uint8Array,
    data: Uint8Array,
  ): Promise<boolean>;
  /**
   * RSASSA-PKCS1-v1_5 over `data` with the RSA key in `spki`; `signature` as the certificate carries it. False for a wrong
   * signature and for a key that doesn't import. Google's RSA root and factory intermediates of Android key attestation (`attest/`).
   */
  rsaVerify(hash: "SHA-256", spki: Uint8Array, signature: Uint8Array, data: Uint8Array): Promise<boolean>;
}

export interface Platform {
  crypto: ConnectorCrypto;
  gzip(data: Uint8Array): Promise<Uint8Array>;
  /** Null as soon as the output passes `maxBytes`: the rest is never inflated. */
  gunzip(data: Uint8Array, maxBytes: number): Promise<Uint8Array | null>;
  utf8Encode(text: string): Uint8Array;
  /** Throws on malformed UTF-8. */
  utf8Decode(bytes: Uint8Array): string;
}
