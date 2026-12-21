/**
 * `Platform` over the web platform's WebCrypto, compression streams and text codecs, which Workers and Node both have. They are
 * passed in rather than read from globals, so the package itself stays free of platform APIs; the Worker passes `globalThis`.
 */
import type { ConnectorCrypto, Platform } from "./crypto";

type Bytes = Uint8Array;

interface SubtleLike {
  importKey(
    format: "raw" | "spki",
    key: Bytes,
    algorithm: unknown,
    extractable: boolean,
    usages: string[],
  ): Promise<unknown>;
  encrypt(algorithm: unknown, key: unknown, data: Bytes): Promise<ArrayBuffer>;
  decrypt(algorithm: unknown, key: unknown, data: Bytes): Promise<ArrayBuffer>;
  digest(algorithm: string, data: Bytes): Promise<ArrayBuffer>;
  sign(algorithm: string, key: unknown, data: Bytes): Promise<ArrayBuffer>;
  verify(algorithm: unknown, key: unknown, signature: Bytes, data: Bytes): Promise<boolean>;
  deriveBits(algorithm: unknown, key: unknown, length: number): Promise<ArrayBuffer>;
}

interface ByteTransform {
  readable: { getReader(): { read(): Promise<{ done: boolean; value?: Bytes }>; cancel(): Promise<void> } };
  writable: { getWriter(): { write(chunk: Bytes): Promise<void>; close(): Promise<void> } };
}

export interface WebGlobals {
  crypto: { subtle: SubtleLike; getRandomValues(array: Bytes): Bytes };
  CompressionStream: new (format: "gzip") => ByteTransform;
  DecompressionStream: new (format: "gzip") => ByteTransform;
  TextEncoder: new () => { encode(text: string): Bytes };
  TextDecoder: new (label: string, options: { fatal: boolean }) => { decode(bytes: Bytes): string };
}

/** Input is fed in slices this large: a slice of the densest deflate inflates to about 1 MB, all a bomb gets past the cap. */
const SLICE = 1_024;

/** `data` through `transform`; null as soon as the output passes `max`, the stream then cancelled. */
async function through(transform: ByteTransform, data: Bytes, max: number): Promise<Bytes | null> {
  const writer = transform.writable.getWriter();
  const reader = transform.readable.getReader();
  const writing = (async () => {
    for (let at = 0; at < data.length; at += SLICE) await writer.write(data.subarray(at, at + SLICE));
    await writer.close();
  })();
  // Cancelling the reader fails the writes still waiting; that is the point, not an error.
  writing.catch(() => undefined);
  const chunks: Bytes[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    size += value.length;
    if (size > max) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  await writing;
  const out = new Uint8Array(chunks.reduce((total, chunk) => total + chunk.length, 0));
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

function webCrypto(web: WebGlobals): ConnectorCrypto {
  const { subtle } = web.crypto;
  // AES-128 and AES-192 keys would import too; every key here is AES-256.
  const aes = (key: Bytes, usage: "encrypt" | "decrypt") => {
    if (key.length !== 32) throw new Error("AES-256-GCM needs a 32-byte key.");
    return subtle.importKey("raw", key, { name: "AES-GCM" }, false, [usage]);
  };
  return {
    randomBytes: (length) => web.crypto.getRandomValues(new Uint8Array(length)),
    sha256: async (data) => new Uint8Array(await subtle.digest("SHA-256", data)),
    hmacSha256: async (key, data) =>
      new Uint8Array(
        await subtle.sign(
          "HMAC",
          await subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]),
          data,
        ),
      ),
    hkdfSha256: async (secret, salt, info, length) =>
      new Uint8Array(
        await subtle.deriveBits(
          { name: "HKDF", hash: "SHA-256", salt, info },
          await subtle.importKey("raw", secret, "HKDF", false, ["deriveBits"]),
          length * 8,
        ),
      ),
    aesGcmEncrypt: async (key, iv, plaintext, aad) =>
      new Uint8Array(
        await subtle.encrypt({ name: "AES-GCM", iv, additionalData: aad }, await aes(key, "encrypt"), plaintext),
      ),
    aesGcmDecrypt: async (key, iv, ciphertext, aad) => {
      const imported = await aes(key, "decrypt");
      try {
        return new Uint8Array(await subtle.decrypt({ name: "AES-GCM", iv, additionalData: aad }, imported, ciphertext));
      } catch {
        return null;
      }
    },
    ecdsaVerify: async (curve, hash, spki, signature, data) => {
      try {
        const key = await subtle.importKey("spki", spki, { name: "ECDSA", namedCurve: curve }, false, ["verify"]);
        return await subtle.verify({ name: "ECDSA", hash }, key, signature, data);
      } catch {
        return false;
      }
    },
    rsaVerify: async (hash, spki, signature, data) => {
      try {
        const key = await subtle.importKey("spki", spki, { name: "RSASSA-PKCS1-v1_5", hash }, false, ["verify"]);
        return await subtle.verify({ name: "RSASSA-PKCS1-v1_5" }, key, signature, data);
      } catch {
        return false;
      }
    },
  };
}

export function webPlatform(web: WebGlobals): Platform {
  const encoder = new web.TextEncoder();
  const decoder = new web.TextDecoder("utf-8", { fatal: true });
  return {
    crypto: webCrypto(web),
    // Without a cap the output is never null.
    gzip: async (data) => (await through(new web.CompressionStream("gzip"), data, Number.POSITIVE_INFINITY)) as Bytes,
    gunzip: (data, maxBytes) => through(new web.DecompressionStream("gzip"), data, maxBytes),
    utf8Encode: (text) => encoder.encode(text),
    utf8Decode: (bytes) => decoder.decode(bytes),
  };
}
