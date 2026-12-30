/** The app's running downloads, one per document whoever asked for it: the sync, or a tap on a file the sync is loading. */
import { notUrgent, type Urgency } from "../http/throttle";
import type { DownloadResult } from "./download";

export interface Transfer {
  /** How it will end. */
  end: Promise<DownloadResult>;
  /** Raised by a tap: a transfer still waiting for its turn goes next. */
  urgency: Urgency;
}

/** By document id. */
export type Transfers = Map<string, Transfer>;

/** Runs `work` for `id` unless its download runs already; without `transfers` it always does. */
export function once(
  transfers: Transfers | undefined,
  id: string,
  work: (urgency?: Urgency) => Promise<DownloadResult>,
): Promise<DownloadResult> {
  if (!transfers) return work();
  if (transfers.has(id)) return Promise.resolve({ kind: "busy" });
  const urgency = notUrgent();
  const end = work(urgency).finally(() => transfers.delete(id));
  transfers.set(id, { end, urgency });
  return end;
}
