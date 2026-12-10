/**
 * Test support, imported only by tests: a backend that records what a sync asked of it (each listing's answer, the files read,
 * the files written), for checking what a sync downloads and uploads.
 */
import type { SyncBackend, SyncList } from "../backend";

export interface Recorded {
  /** Each listing's answer kind: `listing` (a full one), `unchanged` (the backend's 304) or `unavailable`. */
  lists: SyncList["kind"][];
  /** `device/name` of each file read. */
  reads: string[];
  /** `device/name` of each file written. */
  writes: string[];
}

export function recording(backend: SyncBackend): SyncBackend & { recorded: Recorded; clear(): void } {
  const recorded: Recorded = { lists: [], reads: [], writes: [] };
  return {
    ...backend,
    recorded,
    clear() {
      recorded.lists.length = 0;
      recorded.reads.length = 0;
      recorded.writes.length = 0;
    },
    list: async (since) => {
      const answer = await backend.list(since);
      recorded.lists.push(answer.kind);
      return answer;
    },
    read: (file, timeoutMs) => {
      recorded.reads.push(`${file.device}/${file.name}`);
      return backend.read(file, timeoutMs);
    },
    write: (device, name, text) => {
      recorded.writes.push(`${device}/${name}`);
      return backend.write(device, name, text);
    },
  };
}
