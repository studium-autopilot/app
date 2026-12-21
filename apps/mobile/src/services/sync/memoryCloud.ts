/**
 * A cloud in memory that several devices share, each through its own `SyncBackend`: the tests' two and three devices, and the web
 * harness's stand-in for iCloud (`native/webSync.ts`). A file keeps its text and a version that grows with every write; a device
 * can be offline, find its cloud full (its writes then wait on the device and go up once there is room, as iCloud's do), or wait
 * in vain for a file (`DeviceConditions`), and hears every write with the folder it went to, its own uploads too, as iCloud's
 * live query reports them. `sequenced` makes it answer as our relay does (docs/sync.md › Backend): a listing carries a sequence
 * number that every write and removal raises, a listing asked with the current one is `unchanged`, and a write answers the file's
 * new version and that number. `skipEchoWrites` is the backend's (`SyncBackend`): false as iCloud's, true as the relay's.
 */
import type { SyncBackend, SyncFile, SyncReason } from "./backend";

export interface DeviceConditions {
  /** Signed in with iCloud Drive on for the app; false: nothing can be listed, read or written. */
  online(): boolean;
  /** Why it isn't online, where the backend says (the relay); undefined: it doesn't say (iCloud). */
  reason(): SyncReason | undefined;
  /**
   * The server refuses writes now (the relay's pause of every request or of uploads only, or the student's space full): writes
   * answer this and keep nothing.
   */
  refused(): "paused" | "writes-paused" | "full" | null;
  /** The account's storage is full: writes wait on the device until there is room. */
  full(): boolean;
  /** A file's bytes don't arrive (evicted, slow network): its read ends `pending`. */
  pending(file: SyncFile): boolean;
  /** Listed, but gone when read (deleted meanwhile, or iCloud not caught up): its read ends `missing`. */
  missing(file: SyncFile): boolean;
  /** Left out of the listing, which then says it isn't complete (iCloud's own listing took too long). */
  unlisted(file: SyncFile): boolean;
  /** Listed without a version, as a file whose bytes aren't on the device is in a listing of what the folder holds. */
  versionless(file: SyncFile): boolean;
  /**
   * Left out of a listing that still says it is complete, as iCloud's first gathering on a fresh install can finish before the
   * container's metadata from the other devices came.
   */
  behind(file: SyncFile): boolean;
}

export interface MemoryCloud {
  /** Each file by `device/name`. */
  readonly files: ReadonlyMap<string, { text: string; version: number }>;
  /** Puts a file as a device would have written it (another app version, a device not in the test). */
  put(device: string, name: string, text: string): void;
  /** The listing's sequence number now (`sequenced`). */
  seq(): number;
  /** Takes a file away (the student deleted the app's data in iCloud, or a file lost). */
  remove(device: string, name: string): void;
  backend(conditions?: Partial<DeviceConditions>): SyncBackend;
}

export function memoryCloud(
  account = "account-1",
  { sequenced = false, skipEchoWrites = false }: { sequenced?: boolean; skipEchoWrites?: boolean } = {},
): MemoryCloud {
  const files = new Map<string, { text: string; version: number }>();
  const listeners = new Set<(devices: readonly string[]) => void>();
  let versions = 0;
  let seq = 0;
  const put = (device: string, name: string, text: string) => {
    files.set(`${device}/${name}`, { text, version: ++versions });
    seq++;
    for (const heard of listeners) heard([device]);
  };
  return {
    files,
    put: (device, name, text) => put(device, name, text),
    remove: (device, name) => {
      if (files.delete(`${device}/${name}`)) seq++;
    },
    seq: () => seq,
    backend(given = {}) {
      const conditions: DeviceConditions = {
        online: () => true,
        reason: () => undefined,
        refused: () => null,
        full: () => false,
        pending: () => false,
        missing: () => false,
        unlisted: () => false,
        versionless: () => false,
        behind: () => false,
        ...given,
      };
      const unavailable = () => {
        const reason = conditions.reason();
        return reason ? { kind: "unavailable" as const, reason } : { kind: "unavailable" as const };
      };
      const waiting = new Map<string, { device: string; name: string; text: string }>();
      const upload = () => {
        if (!conditions.online() || conditions.full()) return;
        for (const file of waiting.values()) put(file.device, file.name, file.text);
        waiting.clear();
      };
      const backend: SyncBackend = {
        skipEchoWrites,
        availability: async () => {
          upload();
          return conditions.online() ? { kind: "ready", account } : unavailable();
        },
        list: async (since) => {
          if (!conditions.online()) return unavailable();
          if (sequenced && since === seq) return { kind: "unchanged" };
          const all = [...files].map(([path, file]): SyncFile => {
            const [device = "", name = ""] = path.split("/");
            return { device, name, version: String(file.version) };
          });
          const known = all.filter((file) => !conditions.behind(file));
          const shown = known.filter((file) => !conditions.unlisted(file));
          return {
            kind: "listing",
            files: shown.map((file) => (conditions.versionless(file) ? { ...file, version: null } : file)),
            complete: shown.length === known.length,
            seq: sequenced ? seq : null,
          };
        },
        read: async (file) => {
          if (!conditions.online()) return { kind: "failed" };
          if (conditions.pending(file)) return { kind: "pending" };
          if (conditions.missing(file)) return { kind: "missing" };
          const held = files.get(`${file.device}/${file.name}`);
          return held ? { kind: "ok", text: held.text } : { kind: "missing" };
        },
        write: async (device, name, text) => {
          if (!conditions.online()) return { kind: "failed" };
          const refused = conditions.refused();
          if (refused) return { kind: refused };
          const path = `${device}/${name}`;
          waiting.set(path, { device, name, text });
          upload();
          const held = waiting.has(path) ? undefined : files.get(path);
          // Like iCloud, which says only that the write went through; the relay answers the version it stored and its number.
          return sequenced && held
            ? { kind: "ok", version: String(held.version), seq }
            : { kind: "ok", version: null, seq: null };
        },
        full: async () => conditions.full(),
        onChange(heard) {
          listeners.add(heard);
          return () => void listeners.delete(heard);
        },
      };
      return backend;
    },
  };
}
