/**
 * Test support, imported only by tests: the listing filter of a shipped sync build, pinned as that build had it, so a case of an
 * older app reads as a real older app does whatever today's code says. The first sync build (`95baaf5d`, `syncFiles.ts`'s
 * `readChanged`, with core's `isDeviceId` and `EVENT_FILE` of that commit) skips a file before it reads, marks, counts as pending
 * or takes for a newer app's when its folder isn't a device id or its name is neither `state.json` nor `learning-YYYY-MM.jsonl`;
 * every sync build since keeps that filter and those two patterns. So such a build sees a listing without the files it skips.
 */
import type { SyncBackend, SyncFile } from "../../backend";

const DEVICE_AT_95BAAF5D = /^[A-Za-z0-9_-]{1,64}$/;
const EVENT_FILE_AT_95BAAF5D = /^learning-(\d{4})-(\d{2})\.jsonl$/;
const STATE_FILE_AT_95BAAF5D = "state.json";

/** `95baaf5d`'s `if (!isDeviceId(file.device) || (!state && monthOfEventFile(file.name) === null)) continue;`, as a predicate. */
export const oldReaderSkips = (file: Pick<SyncFile, "device" | "name">): boolean =>
  !DEVICE_AT_95BAAF5D.test(file.device) || (file.name !== STATE_FILE_AT_95BAAF5D && !EVENT_FILE_AT_95BAAF5D.test(file.name));

/** `backend` as such a build reads it: its listings without the files that build skips. */
export function asOldReader(backend: SyncBackend): SyncBackend {
  return {
    ...backend,
    list: async (since) => {
      const listing = await backend.list(since);
      return listing.kind === "listing" ? { ...listing, files: listing.files.filter((file) => !oldReaderSkips(file)) } : listing;
    },
  };
}
