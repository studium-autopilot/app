/** Test support, imported only by tests: taps beside a running sync, wired as the app does it. */
import { THROTTLE } from "../config";
import { createPlacing } from "./placing";
import type { DocumentStore } from "./store";
import { syncDocuments } from "./sync";
import { downloadDocument } from "./tap";
import { createHarness, oneCourse, type PageItem } from "./testing";
import type { Transfers } from "./transfers";

export const SECOND = 1_000;
export const DATE = "12. Okt 2026, 09:31";
export const FILE = /1001/;

/** Syncs and taps with one throttle, the running downloads, one queue and one tree for what they change. */
export function world(items: readonly PageItem[], ms: (url: string) => number, slowRows = false) {
  const h = createHarness({ network: THROTTLE.ilias });
  oneCourse(h, items);
  h.ilias.latencyMs = (request) => ms(request.url);
  const transfers: Transfers = new Map();
  /** A second between reading a row and writing it back: whoever changes it meanwhile is seen in the result. */
  const slow: DocumentStore = {
    ...h.store,
    document: async (id) => {
      const row = await h.store.document(id);
      await h.sleep(SECOND);
      return row;
    },
  };
  const deps = { ...h, store: slowRows ? slow : h.store, transfers, placing: createPlacing() };
  return {
    h,
    transfers,
    requested: () => h.requests.filter((request) => FILE.test(request.url)).length,
    row: (id = "1001") => h.store.dump().documents.find((row) => row.id === id),
    sync: (signal?: Parameters<typeof syncDocuments>[0]["signal"]) =>
      syncDocuments({ ...deps, budget: { ms: 3_600_000 }, ...(signal ? { signal } : {}) }),
    tap: (id = "1001") => downloadDocument(id, deps),
  };
}
/** Too big for a sync: only the tap loads it. */
export const script: PageItem = { ref: "1001", type: "file", title: "Skript", props: ["pdf", "60 MB", DATE] };
