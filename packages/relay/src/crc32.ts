/**
 * CRC-32 as gzip's trailer holds it (RFC 1952 §8, the reflected polynomial 0xEDB88320), by a 256-entry table. The package checks
 * the trailer itself (`gzip.ts`) because fflate's gunzip on the devices doesn't.
 */
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) crc = (TABLE[(crc ^ (data[i] as number)) & 0xff] as number) ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
