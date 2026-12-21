/** Byte helpers over `@studium-autopilot/core` plus PDF-only Latin-1 byte string conversion. */
export { concatBytes, crc32, utf8Encode as utf8Bytes, utf8Length } from "@studium-autopilot/core";

/** A string whose characters are all below 256, one byte each (the PDF writer builds its file this way). */
export function binaryBytes(binary: string): Uint8Array {
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i) & 0xff;
  return out;
}
