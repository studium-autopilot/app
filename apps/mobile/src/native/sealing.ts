/**
 * What the connector's crypto needs on the device: sealing the snapshot (`SealPlatform`) and opening a deck an assistant sent
 * (`OpenPlatform`). Random bytes and AES-256-GCM from expo-crypto (CommonCrypto and CryptoKit on iOS, Conscrypt on Android, WebCrypto on
 * web), gzip and gunzip from fflate (Hermes has no CompressionStream). The server opens and seals with WebCrypto and the web streams;
 * `sealing.test.ts` checks the two agree both ways.
 */
import {
  aesDecryptAsync,
  aesEncryptAsync,
  AESEncryptionKey,
  AESSealedData,
  CryptoDigestAlgorithm,
  digest,
  getRandomValues,
} from "expo-crypto";
import { Gunzip, gzipSync } from "fflate";
import type { OpenPlatform, SealPlatform } from "@studium-autopilot/connector/client";
import type { RelayPlatform } from "@studium-autopilot/relay";

const TAG_BYTES = 16;
/** What gunzip is fed at a time, so a blob that inflates past the cap stops within a slice of it. */
const SLICE_BYTES = 1024;

const utf8 = { encode: (text: string) => new TextEncoder().encode(text) };

export const sealPlatform: SealPlatform = {
  crypto: {
    randomBytes: (length) => getRandomValues(new Uint8Array(length)),
    async aesGcmEncrypt(key, iv, plaintext, aad) {
      const sealed = await aesEncryptAsync(plaintext, await AESEncryptionKey.import(key), {
        nonce: { bytes: iv },
        additionalData: aad,
      });
      return sealed.ciphertext({ includeTag: true });
    },
  },
  gzip: async (data) => gzipSync(data),
  utf8Encode: utf8.encode,
};

/**
 * gunzip that stops as soon as the output passes `maxBytes` (null then): fed in 1 KB slices, the rest is never inflated. Throws on
 * bytes that aren't gzip, as the server's does.
 */
function cappedGunzip(data: Uint8Array, maxBytes: number): Uint8Array | null {
  const parts: Uint8Array[] = [];
  let length = 0;
  let over = false;
  const inflater = new Gunzip((chunk) => {
    length += chunk.length;
    if (length > maxBytes) over = true;
    else parts.push(chunk);
  });
  for (let at = 0; at < data.length && !over; at += SLICE_BYTES)
    inflater.push(data.subarray(at, at + SLICE_BYTES), at + SLICE_BYTES >= data.length);
  if (over) return null;
  const out = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

export const openPlatform: OpenPlatform = {
  crypto: {
    /**
     * Null when the tag doesn't verify (expo-crypto throws then): a wrong key, other associated data, changed bytes. A call that
     * fails otherwise throws the same kind of exception, so null may be that too: the relay's reads confirm one before they count
     * the bytes as never opening (`services/relay/opening.ts`).
     *
     * The plaintext is cut to the ciphertext's length without the tag, which GCM's plaintext always has: on Android 9 and older,
     * Conscrypt counts the tag in its output estimate and expo-crypto before 58.0.9 returns the whole buffer, the plaintext and
     * 16 zero bytes behind it (expo/expo#54151). Every format then read as broken there: a join, a name, a label, a file. Where
     * the length is right (iOS, web, Android 10 on) the cut changes nothing, and a plaintext's own trailing zeros lie inside it.
     * It can go once the lock has expo-crypto 58.0.9 or later on every runtime still served.
     */
    async aesGcmDecrypt(key, iv, ciphertext, aad) {
      try {
        const sealed = AESSealedData.fromParts(iv, ciphertext, TAG_BYTES);
        const plaintext = await aesDecryptAsync(sealed, await AESEncryptionKey.import(key), { additionalData: aad });
        return plaintext.subarray(0, ciphertext.length - TAG_BYTES);
      } catch {
        return null;
      }
    },
  },
  gunzip: async (data, maxBytes) => cappedGunzip(data, maxBytes),
  // Hermes's TextDecoder knows UTF-8 only and no `fatal`: a malformed byte becomes U+FFFD, and the deck's reader checks the rest.
  utf8Decode: (bytes) => new TextDecoder().decode(bytes),
  utf8Encode: utf8.encode,
};

/** SHA-256 as bytes (App Attest's client data hash, the snapshot's content hash). */
export async function sha256Bytes(bytes: Uint8Array): Promise<Uint8Array> {
  return new Uint8Array(await digest(CryptoDigestAlgorithm.SHA256, bytes as Uint8Array<ArrayBuffer>));
}

/**
 * What the sync relay's formats need (`@studium-autopilot/relay`): the same AES-256-GCM, gzip and capped gunzip, and SHA-256, on
 * which the package builds HMAC and HKDF (expo-crypto has neither). `relayAgreement.test.ts` holds its bytes to
 * WebCrypto's, the Worker's and Windows'.
 */
export const relayPlatform: RelayPlatform = {
  crypto: {
    randomBytes: sealPlatform.crypto.randomBytes,
    aesGcmEncrypt: sealPlatform.crypto.aesGcmEncrypt,
    aesGcmDecrypt: openPlatform.crypto.aesGcmDecrypt,
    sha256: sha256Bytes,
  },
  gzip: sealPlatform.gzip,
  gunzip: openPlatform.gunzip,
  utf8Encode: utf8.encode,
  utf8Decode: openPlatform.utf8Decode,
};
