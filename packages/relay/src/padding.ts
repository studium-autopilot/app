/**
 * A file's gzip padded before sealing, so the server learns its size only in 4 KiB steps: a 4-byte big-endian length of the
 * gzip, the gzip, then zeros up to the next multiple of 4,096 bytes. A length that already ends on a multiple gets no padding,
 * so every input has exactly one padded form, and `unpad` accepts only that form.
 */
export const PAD_BLOCK = 4_096;
const LENGTH_BYTES = 4;

export function pad(data: Uint8Array): Uint8Array {
  if (data.length > 0xffff_ffff - LENGTH_BYTES) throw new RangeError("A padded file holds less than 4 GiB.");
  const used = LENGTH_BYTES + data.length;
  const out = new Uint8Array(Math.ceil(used / PAD_BLOCK) * PAD_BLOCK);
  new DataView(out.buffer).setUint32(0, data.length, false);
  out.set(data, LENGTH_BYTES);
  return out;
}

/** The data, or null when `padded` isn't what `pad` makes: a length off a 4 KiB step, a length past the end, a padding byte not 0. */
export function unpad(padded: Uint8Array): Uint8Array | null {
  if (padded.length === 0 || padded.length % PAD_BLOCK !== 0) return null;
  const length = new DataView(padded.buffer, padded.byteOffset, padded.byteLength).getUint32(0, false);
  const end = LENGTH_BYTES + length;
  if (end > padded.length || padded.length - end >= PAD_BLOCK) return null;
  for (let i = end; i < padded.length; i++) if (padded[i] !== 0) return null;
  return padded.subarray(LENGTH_BYTES, end);
}
