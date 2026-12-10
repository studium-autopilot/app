/**
 * FNV-1a (32 bit) for stable keys and deterministic "random" order. Not for security; SHA-256 of files is computed natively and
 * injected where needed.
 */
export function fnv1a32(value: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Eight hex digits, the form used in keys. */
export function shortHash(value: string): string {
  return fnv1a32(value).toString(16).padStart(8, "0");
}

/** Deterministic number in [0, 1) from a seed string, identical on every device. */
export function seededUnit(seed: string): number {
  return fnv1a32(seed) / 0x1_0000_0000;
}
