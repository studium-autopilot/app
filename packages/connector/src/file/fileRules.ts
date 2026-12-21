/**
 * The limits of `get_document` (docs/connector.md › Files › Limits), in one place for the access, the routes and the docs' sums.
 * Each is checked by the statement that writes (`fileStore.ts`), so requests at once can't pass it.
 */

/**
 * Files a link may be asked for in a Berlin day, each waking its device: a student's day of figures many times over. Each lets
 * the device upload once, which keeps a credential's D1 day under 8 % with failed pushes and failed uploads too
 * (`fileWrites.test.ts`).
 */
export const FILES_PER_DAY = 17;
/**
 * Requests everyone's links may hold at once (each goes after `COPY_MS`): what bounds their rows in D1. At their largest they take
 * about 1.3 MB, what is left below the 400 MB check beside 3,000 links at their caps (`registrationStorage.test.ts`).
 */
export const MAX_WAITING = 1_000;
/** Uploads a UTC day, everyone's together: 31 days at the cap are 93,000 of R2's free million writes a month. */
export const UPLOADS_PER_DAY = 3_000;
/** What everyone's copies may hold in R2 at once, in sealed bytes; the oldest go first to make room for a new one. */
export const MAX_STORED = 80_000_000;
/** How long a request and its copy stay: a follow-up question about the same file within the hour costs no new upload. */
export const COPY_MS = 3_600_000;
/** A request isn't sent to the device again sooner than this after its last wake (a retry while the device is on it). */
export const AGAIN_MS = 30_000;
/**
 * How long a tool call waits for the device's upload: wall time, not CPU. How long the clients (the Claude app, Claude Code,
 * ChatGPT) let a tool call run isn't measured, so it stays below half a minute.
 */
export const WAIT_MS = 25_000;
/**
 * How often a call looks at D1 while it waits, whatever `WAIT_MS` is: with everything else the call asks, about half of D1's 50
 * queries a Worker invocation on the Free plan (`files.test.ts` pins the count at the longest wait).
 */
export const LOOKS = 19;
/** The first pauses, short while a phone that is awake answers within seconds. */
const QUICK_MS: readonly number[] = [500, 500, 500, 500, ...Array<number>(7).fill(1_000)];
const QUICK_TOTAL = QUICK_MS.reduce((sum, ms) => sum + ms, 0);
/** The pauses between the looks: `LOOKS` of them, the quick ones and then the rest of `WAIT_MS` in equal parts. */
export const WAITS_MS: readonly number[] = [
  ...QUICK_MS,
  ...Array<number>(LOOKS - QUICK_MS.length).fill((WAIT_MS - QUICK_TOTAL) / (LOOKS - QUICK_MS.length)),
];
/**
 * A link's device may change its registration (a new push address) this long after the last change: an address changes when the
 * app is reinstalled or restored, and an hour keeps a credential toggling it to 48 rows a day.
 */
export const DEVICE_EVERY_MS = 3_600_000;
/**
 * A claim that never became a copy (the upload's request died) holds its request; this long after it, a call wakes it again
 * (counted as one of the day's), and the device may upload once more.
 */
export const CLAIM_MS = 60_000;
