/**
 * Short texts (labels, names) are padded with zeros to one fixed length before sealing, so the sealed length says nothing about
 * them. The texts hold no zero byte, so the padding starts at the first zero, and every text has exactly one padded form.
 */

/** The text's bytes, or null unless `padded` is exactly `length` bytes of a non-empty text and then only zeros. */
export function withoutZeroPadding(padded: Uint8Array, length: number): Uint8Array | null {
  if (padded.length !== length) return null;
  const first = padded.indexOf(0);
  const end = first < 0 ? length : first;
  if (end === 0) return null;
  for (let i = end; i < length; i++) if (padded[i] !== 0) return null;
  return padded.subarray(0, end);
}
