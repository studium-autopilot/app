/**
 * Opened bytes read as UTF-8 text, to one verdict on every device, for every format that carries text (files, names, labels,
 * join payloads). The platforms' decoders differ: WebCrypto's throws on malformed bytes and drops a leading byte-order mark,
 * Hermes's turns malformed bytes into U+FFFD, and whether it drops the mark is unverified. So the package accepts only bytes
 * that decode and encode back to themselves, and never a leading mark (EF BB BF), which sealing refuses too.
 */
import type { RelayPlatform } from "./platform";

const BYTE_ORDER_MARK = 0xfeff;

/** True when `text` starts with U+FEFF: opening would refuse it, so sealing does. */
export const startsWithByteOrderMark = (text: string): boolean => text.charCodeAt(0) === BYTE_ORDER_MARK;

/** The text, or null when the bytes aren't well-formed UTF-8 or start with a byte-order mark. */
export function decodeUtf8(platform: RelayPlatform, bytes: Uint8Array): string | null {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return null;
  let text: string;
  try {
    text = platform.utf8Decode(bytes);
  } catch {
    return null;
  }
  const again = platform.utf8Encode(text);
  if (again.length !== bytes.length) return null;
  for (let i = 0; i < bytes.length; i++) if (again[i] !== bytes[i]) return null;
  return text;
}
