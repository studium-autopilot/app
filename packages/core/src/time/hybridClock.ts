/**
 * Hybrid logical clock: a device stamps each write with max(now, last seen + 1), where "last seen" covers its own stamps and
 * every stamp it has merged from other devices. A write made after seeing another device's write always sorts after it, and
 * two writes on one device never share a time. The learning log's event times and the `updated_at` of the student's rows (which
 * sync merges by last writer wins) both follow this rule.
 */

/** Stamps from other devices count at most this far ahead of this device's clock: a phone set days ahead must not drag along
 * every later stamp (and so the cards' due dates). */
export const MAX_CLOCK_SKEW_MS = 10 * 60_000;

/** The next stamp after `last`. */
export function nextStamp(last: number, now: number): number {
  return Math.max(Math.round(now), last + 1);
}

/** `last` after seeing another device's stamp. */
export function observeStamp(last: number, foreign: number, now: number): number {
  return Math.max(last, Math.min(foreign, now + MAX_CLOCK_SKEW_MS));
}
