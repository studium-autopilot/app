/**
 * One push of the mirror, planned from what the device has and what the server is known to hold (the app's docs/mirror.md ›
 * A push): the blobs to upload within the budget, the manifest naming what is up, and the blobs to delete once it is. Blobs are
 * named by their content, so a rename in ILIAS changes only the manifest, an interrupted push just runs again, and two files with
 * the same bytes are one upload.
 */
import { mirrorManifest, withinMirrorLimit, type MirrorEntry } from "./mirrorManifest";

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

export interface MirrorPlan {
  /** One entry per blob to upload, the oldest download first. */
  uploads: MirrorEntry[];
  /** Blobs on the server that no entry names any more, for after the manifest. */
  deletes: string[];
}

const expectedMs = (size: number) => MIRROR_REQUEST_RESERVE_MS + (size / MIRROR_BYTES_PER_SECOND) * 1000;

const oldestFirst = (a: MirrorEntry, b: MirrorEntry) =>
  a.downloadedAt - b.downloadedAt || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);

/**
 * Uploads in the queue's order that fit the budget. One that doesn't fit is skipped, not waited for: a large file left for the
 * foreground's longer budget never holds back the smaller ones behind it in the background task.
 */
export function planMirror({ entries: all, known, budgetMs }: MirrorPlanInput): MirrorPlan {
  const entries = withinMirrorLimit(all);
  const wanted = new Set(entries.map((entry) => entry.sha256));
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
  const deletes = [...known].filter((sha) => !wanted.has(sha)).sort();
  return { uploads, deletes };
}

/** The manifest for what the server holds now: only entries whose blob is up, and how many still wait. */
export function manifestFor(
  all: readonly MirrorEntry[],
  known: ReadonlySet<string>,
  writer: string,
): { text: string; named: number } {
  const entries = withinMirrorLimit(all);
  const up = entries.filter((entry) => known.has(entry.sha256));
  return { text: mirrorManifest(up, { writer, pending: entries.length - up.length }), named: up.length };
}
