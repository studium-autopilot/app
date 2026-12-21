/**
 * Sync's backend on iCloud (`services/sync/backend.ts`, docs/sync.md › Backend): the document-files module's sync functions
 * (`SyncFolder.swift`), on files in the app's iCloud container outside the student's visible folder. Binaries before runtime 6
 * have the module without them: then this is null, and the app neither syncs nor shows the switch.
 */
import { requireOptionalNativeModule, type EventEmitter } from "expo";
import type { SyncBackend, SyncFile, SyncList, SyncRead } from "../services/sync/backend";

/** How long a listing waits for iCloud's before it takes what the folder holds. */
const LIST_TIMEOUT_MS = 15_000;

interface NativeSyncFile {
  device: string;
  name: string;
  size?: number;
  /** Milliseconds since 1970. */
  modifiedAt?: number;
}

type SyncModule = EventEmitter<{ onSyncChange: (event: { devices?: unknown }) => void }> & {
  syncAccount?(): Promise<string | null>;
  /** `complete` false: iCloud's listing took too long, and what the folder holds came instead. */
  syncList?(timeoutMs: number): Promise<{ files: NativeSyncFile[]; complete: boolean } | null>;
  syncRead?(device: string, name: string, timeoutMs: number): Promise<SyncRead>;
  syncWrite?(device: string, name: string, text: string): Promise<"ok" | "failed">;
  syncFull?(device: string): Promise<boolean>;
};

const native = requireOptionalNativeModule<SyncModule>("DocumentFiles");

/**
 * A file's version: its size and time, which change with every write (writes are seconds apart, `state/syncWork.ts`). None
 * when either is unknown (an evicted file in the folder's listing): such a file is read at every sync.
 */
const fileOf = (file: NativeSyncFile): SyncFile => ({
  device: file.device,
  name: file.name,
  version: file.size === undefined || file.modifiedAt === undefined ? null : `${file.size}:${file.modifiedAt}`,
});

/** Null when the binary predates the sync functions. Each is a method of the native object, so it is bound to it. */
function iCloudBackend(module: SyncModule): SyncBackend | null {
  if (!module.syncAccount || !module.syncList || !module.syncRead || !module.syncWrite || !module.syncFull) return null;
  const account = module.syncAccount.bind(module);
  const list = module.syncList.bind(module);
  const read = module.syncRead.bind(module);
  const write = module.syncWrite.bind(module);
  const full = module.syncFull.bind(module);
  return {
    // Writes cost nothing: after a merge the state file is written, so no row rests on another device's file.
    skipEchoWrites: false,
    availability: async () => {
      const key = await account();
      return key ? { kind: "ready", account: key } : { kind: "unavailable" };
    },
    // iCloud has no sequence number for its listing: every listing is a full one, whatever `since` says.
    list: async (): Promise<SyncList> => {
      const listing = await list(LIST_TIMEOUT_MS);
      return listing
        ? { kind: "listing", files: listing.files.map(fileOf), complete: listing.complete, seq: null }
        : { kind: "unavailable" };
    },
    read: (file, timeoutMs) => read(file.device, file.name, timeoutMs),
    // The version a write leaves comes from iCloud's next listing: this device reads its own file back once.
    write: async (device, name, text) =>
      (await write(device, name, text)) === "ok" ? { kind: "ok", version: null, seq: null } : { kind: "failed" },
    full: (device) => full(device),
    onChange(listener) {
      const subscription = module.addListener("onSyncChange", (event) => {
        const devices = Array.isArray(event.devices)
          ? event.devices.filter((one): one is string => typeof one === "string")
          : [];
        listener(devices.length > 0 ? devices : null);
      });
      return () => subscription.remove();
    },
  };
}

export const iCloudSync: SyncBackend | null = native ? iCloudBackend(native) : null;
