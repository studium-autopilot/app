/** The app's running downloads, one per document whoever asked for it: the sync, or a tap on a file the sync is loading. */
import type { DownloadResult } from "./download";

/** By document id, each with how it will end. */
export type Transfers = Map<string, Promise<DownloadResult>>;

/** Runs `work` for `id` unless its download runs already; without `transfers` it always does. */
export function once(
  transfers: Transfers | undefined,
  id: string,
  work: () => Promise<DownloadResult>,
): Promise<DownloadResult> {
  if (!transfers) return work();
  if (transfers.has(id)) return Promise.resolve({ kind: "busy" });
  const running = work().finally(() => transfers.delete(id));
  transfers.set(id, running);
  return running;
}
