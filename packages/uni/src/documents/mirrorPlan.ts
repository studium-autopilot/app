/**
 * One push of the mirror, planned from what the device has and what the server is known to hold (the app's):
 * the blobs to upload within the budget. Blobs are named by their content, so a rename in ILIAS changes only the manifest, an
 * interrupted push just runs again, and two files with the same bytes are one upload. What stays on the server, and what the
 * manifest then names: `mirrorKeep.ts`.
 */
import { withinMirrorLimit, type MirrorEntry } from "./mirrorManifest";

/** As the downloads assume (`sync.ts`): a push only starts an upload it can finish in the time left. */
export const MIRROR_BYTES_PER_SECOND = 1_000_000;
/** Per upload: the HEAD before it and the answer after it. */
export const MIRROR_REQUEST_RESERVE_MS = 1_000;

export interface MirrorPlanInput {
  entries: readonly MirrorEntry[];
  /** Blobs the server holds, as far as this device knows: uploaded, or found by a HEAD. */
  known: ReadonlySet<string>;
  budgetMs: number;
}

const expectedMs = (size: number) => MIRROR_REQUEST_RESERVE_MS + (size / MIRROR_BYTES_PER_SECOND) * 1000;

const oldestFirst = (a: MirrorEntry, b: MirrorEntry) =>
  a.downloadedAt - b.downloadedAt || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);

/**
 * One entry per blob to upload, the oldest download first, as far as they fit the budget. One that doesn't fit is skipped, not waited for: a large file left for the
 * foreground's longer budget never holds back the smaller ones behind it in the background task.
 */
export function planMirror({ entries: all, known, budgetMs }: MirrorPlanInput): MirrorEntry[] {
  const entries = withinMirrorLimit(all);
  const uploads: MirrorEntry[] = [];
  const queued = new Set<string>();
  let left = budgetMs;
  for (const entry of [...entries].sort(oldestFirst)) {
    if (known.has(entry.sha256) || queued.has(entry.sha256)) continue;
    const cost = expectedMs(entry.size);
    if (cost > left) continue;
    left -= cost;
    queued.add(entry.sha256);
    uploads.push(entry);
  }
  return uploads;
}
