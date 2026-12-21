/**
 * Test support, imported only by tests: platforms whose AES-GCM or UTF-8 binding differs from every other device kind's while it
 * opens its own bytes, or fails only on the others', the way a native binding can, and one whose random draws aren't
 * (`selfCheck.ts`). Each wraps a working platform.
 */
import type { RelayCrypto, RelayPlatform } from "../platform";
import type { SelfCheckStep } from "../selfCheck";

const TAG_BYTES = 16;

const withAes = (
  platform: RelayPlatform,
  aes: Pick<RelayCrypto, "aesGcmEncrypt" | "aesGcmDecrypt">,
): RelayPlatform => ({
  ...platform,
  crypto: { ...platform.crypto, ...aes },
});

/** Android 9's expo-crypto before 58.0.9 (expo/expo#54151), raw: every plaintext comes back with 16 zero bytes behind it. */
export const zerosAppended = (platform: RelayPlatform): RelayPlatform =>
  withAes(platform, {
    aesGcmEncrypt: platform.crypto.aesGcmEncrypt,
    async aesGcmDecrypt(key, iv, ciphertext, aad) {
      const plain = await platform.crypto.aesGcmDecrypt(key, iv, ciphertext, aad);
      return plain && Uint8Array.from([...plain, ...new Uint8Array(TAG_BYTES)]);
    },
  });

/** `platform`'s plaintext cut to the ciphertext's length without the tag, as the app's `native/sealing.ts` cuts expo-crypto's. */
export const cutToLength = (platform: RelayPlatform): RelayPlatform =>
  withAes(platform, {
    aesGcmEncrypt: platform.crypto.aesGcmEncrypt,
    async aesGcmDecrypt(key, iv, ciphertext, aad) {
      return (
        (await platform.crypto.aesGcmDecrypt(key, iv, ciphertext, aad))?.subarray(0, ciphertext.length - TAG_BYTES) ??
        null
      );
    },
  });

/** A binding that never passes the associated data on, where `drops` says (every format by default). */
export function aadDropped(platform: RelayPlatform, drops: (aad: string) => boolean = () => true): RelayPlatform {
  const aadOf = (aad: Uint8Array) => (drops(platform.utf8Decode(aad)) ? new Uint8Array(0) : aad);
  return withAes(platform, {
    aesGcmEncrypt: (key, iv, plain, aad) => platform.crypto.aesGcmEncrypt(key, iv, plain, aadOf(aad)),
    aesGcmDecrypt: (key, iv, ciphertext, aad) => platform.crypto.aesGcmDecrypt(key, iv, ciphertext, aadOf(aad)),
  });
}

/** A binding that puts the tag before the ciphertext, and reads it from there. */
export const tagSwapped = (platform: RelayPlatform): RelayPlatform =>
  withAes(platform, {
    async aesGcmEncrypt(key, iv, plain, aad) {
      const sealed = await platform.crypto.aesGcmEncrypt(key, iv, plain, aad);
      return Uint8Array.from([...sealed.subarray(-TAG_BYTES), ...sealed.subarray(0, -TAG_BYTES)]);
    },
    aesGcmDecrypt: (key, iv, ciphertext, aad) =>
      platform.crypto.aesGcmDecrypt(
        key,
        iv,
        Uint8Array.from([...ciphertext.subarray(TAG_BYTES), ...ciphertext.subarray(0, TAG_BYTES)]),
        aad,
      ),
  });

/**
 * A binding right for `limit` bytes of plaintext and wrong past them, as one that copies in slices can be: one ciphertext byte
 * past `limit` flipped, and flipped back when it opens its own.
 */
export function wrongPast(limit: number): (platform: RelayPlatform) => RelayPlatform {
  const flipped = (bytes: Uint8Array) => bytes.map((byte, i) => (i === limit ? byte ^ 1 : byte));
  return (platform) =>
    withAes(platform, {
      async aesGcmEncrypt(key, iv, plain, aad) {
        const sealed = await platform.crypto.aesGcmEncrypt(key, iv, plain, aad);
        return plain.length > limit ? flipped(sealed) : sealed;
      },
      aesGcmDecrypt: (key, iv, ciphertext, aad) =>
        platform.crypto.aesGcmDecrypt(
          key,
          iv,
          ciphertext.length - TAG_BYTES > limit ? flipped(ciphertext) : ciphertext,
          aad,
        ),
    });
}

/** UTF-8 right in the BMP, but each half of a surrogate pair written as 3 bytes (CESU-8, Java's "modified UTF-8"). */
export const cesu8 = (platform: RelayPlatform): RelayPlatform => ({
  ...platform,
  utf8Encode(text) {
    const out: number[] = [];
    for (const unit of Array.from({ length: text.length }, (_, i) => text.charCodeAt(i))) {
      if (unit >= 0xd800 && unit <= 0xdfff)
        out.push(0xe0 | (unit >> 12), 0x80 | ((unit >> 6) & 0x3f), 0x80 | (unit & 0x3f));
      else out.push(...platform.utf8Encode(String.fromCharCode(unit)));
    }
    return Uint8Array.from(out);
  },
});

/** A `randomBytes` that answers the same bytes every time: what it seals opens everywhere, but every S and IV is one. */
export const constantRandom = (platform: RelayPlatform): RelayPlatform => ({
  ...platform,
  crypto: { ...platform.crypto, randomBytes: (length) => new Uint8Array(length).fill(7) },
});

/** The bindings the self-check must refuse, by name, with the step it names. */
export const BROKEN_PLATFORMS: readonly [string, (platform: RelayPlatform) => RelayPlatform, SelfCheckStep][] = [
  ["16 zero bytes appended to every plaintext", zerosAppended, "file"],
  ["the associated data dropped", aadDropped, "file"],
  ["the tag before the ciphertext", tagSwapped, "file"],
  ["AES-GCM wrong past one 4 KiB block", wrongPast(4_096), "file"],
  ["AES-GCM wrong past 64 KiB", wrongPast(65_536), "file"],
  ["UTF-8 as CESU-8 outside the BMP", cesu8, "file"],
  ["the same random bytes every draw", constantRandom, "random"],
];
