/**
 * The relay's caps and times (design §3; R0's measurements, D532). Sizes are decimal: MB = 10^6 bytes, as Cloudflare counts.
 * Days for the caps a student meets are Berlin days; the relay's own totals count UTC days, as Cloudflare's free limits do.
 */
import { BUDGETS } from "./budgets";

export const LIMITS = {
  /** A sealed file: the largest measured, a heavy `state.json`, is 291 KB. */
  fileBytes: 4_000_000,
  /** A space of two or more devices; a heavy two-device space after a year is 1.14 MB. */
  spaceBytes: 8_000_000,
  /** A space of one device: its first MB, `state.json` first; the rest waits on the device until a second one joins. */
  loneBytes: 1_000_000,
  /** Every space together: the relay's hard share of R2's free 10 GB. */
  relayBytes: BUDGETS.bytes,
  files: 400,
  devices: 8,
  /**
   * Uploads a day. A heavy day alone is about 10; the rest is for two devices open side by side, where a change goes at once. The
   * relay's own day (`BUDGETS`) binds long before many devices use theirs up.
   */
  devicePuts: 100,
  spacePuts: 240,
  joinsPerDay: 20,
  /** A join blob, decoded: S wrapped under the code with the member's slot and sealed label. */
  joinBlobBytes: 512,
  /** A request body other than a PUT's. */
  bodyBytes: 65_536,
} as const;

/**
 * Spaces of class `open` (design §3b, R8): made by a proof of work, which anyone with a processor can give, so they come from a
 * pool of their own and are limited until an attested device joins. The bytes of a full pool stay below where the brake stops new
 * devices, and the day's use has a share of its own (`OPEN_SHARE`; both in `budgets.test.ts`), so they can't stop the others. Its files are few
 * enough that deleting every space of a full pool at once still leaves the attested ones' share of the rows. An `open` space is deleted after `loneMs` with one
 * device, or `idleDays` without a PUT.
 */
export const OPEN = {
  perDay: 20,
  atOnce: 200,
  /** A heavy two-device space after a year is 1.14 MB. */
  spaceBytes: 2_000_000,
  /** Two devices' months of four years; each is a row more to delete. */
  files: 100,
  spacePuts: 30,
  loneMs: 24 * 60 * 60_000,
  idleDays: 14,
} as const;

const MINUTE_MS = 60_000;

export const TIMES = {
  challengeMs: 5 * MINUTE_MS,
  joinMs: 10 * MINUTE_MS,
  /** A claim's body must have arrived within this; the bucket aborts it then. */
  claimMs: 5 * MINUTE_MS,
  /** A claim whose deadline passed longer ago than this is taken over by the next claim of its pathId. */
  takeoverMs: MINUTE_MS,
  /** The janitor releases claims older than this: twice the deadline, so no live PUT can still confirm one. */
  claimAbandonedMs: 10 * MINUTE_MS,
  /** The sweep deletes an object without a row only when R2 took it longer ago than this. */
  sweepGraceMs: 60 * MINUTE_MS,
} as const;

export const DAYS = {
  /** A device unseen this long is removed, and with its space's last device the space. */
  unseen: 90,
  /** A space with one device this long is deleted (reason `expired`); the device keeps everything. */
  lone: 7,
  /** A sweep pass starts at most this often. */
  sweep: 7,
} as const;
