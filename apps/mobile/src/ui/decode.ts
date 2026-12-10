/**
 * A URI component decoded, or null where its escapes are broken ("%E0%A4%A"): `decodeURIComponent` throws there, and a link
 * from outside (a deep link, a mail's `mailto:`) must never take a screen down while it renders.
 */
export function decodeComponent(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}
