/**
 * Where the devices' sync files live: one folder per device, which its device writes, and where another
 * device holds events of that folder the backend lacks, that device too (`carry.ts`; two devices with
 * one id write one folder). The merge (core `sync/`) and the service (`runSync.ts`)
 * know nothing of what is behind it: iCloud (`native/iCloudSync.ts`), and our relay, which encrypts each file on the device
 * before it leaves. A device may use both; each has its own marks (`SyncKey`).
 */
import type { IsoDate } from "@studium-autopilot/core";

export interface SyncFile {
  device: string;
  name: string;
  /**
   * Changes whenever the file does (iCloud: size and modification time); a file read at a version isn't read again. Null when
   * the listing can't say (a file whose bytes aren't on this device, in a listing of what the folder holds).
   */
  version: string | null;
}

export interface SyncListing {
  files: SyncFile[];
  /**
   * Every file in the cloud is listed, also those whose bytes aren't on this device; false: only what this device holds (iCloud's
   * own listing took too long), so a file left out may still exist. Without a `seq` (iCloud) a complete listing can still lack a
   * file another device wrote whose metadata hasn't come (a fresh install's first gathering): `carry.ts` creates no file there
   * that its own device may have written.
   */
  complete: boolean;
  /**
   * The listing's sequence number (the relay's `list_seq`), which rises with every change of the files, this device's own writes
   * included; asked again with it, the backend answers `unchanged` while it stands. A complete listing with a number shows every
   * file as of that number (one that lags it would hide a file behind every `unchanged`); an incomplete one isn't kept. Null: the
   * backend has none (iCloud).
   */
  seq: number | null;
  /** How many devices share the files, where the backend says (the relay's space); absent: it doesn't (iCloud). */
  devices?: number;
  /** Whether that space is of class `open` (docs/relay.md › `open`), given with `devices`; absent where `devices` is. */
  open?: boolean;
}

/**
 * Why a backend can't be used now, where it can tell: `offline` (no connection), `removed` (this device was taken out of the
 * student's devices), `no-key` (the key that opens the files isn't on this device), `paused` (the server takes no requests now).
 * Absent: it doesn't say (iCloud: nobody signed in, or iCloud Drive off for the app).
 */
export type SyncReason = "offline" | "removed" | "no-key" | "paused";

export type SyncAvailability =
  /** `account`: a key for the cloud account; another account's files are other files. */
  { kind: "ready"; account: string } | { kind: "unavailable"; reason?: SyncReason };

export type SyncList =
  | ({ kind: "listing" } & SyncListing)
  /** Nothing changed since the listing whose `seq` was given: the files are as they were then. */
  | { kind: "unchanged" }
  | { kind: "unavailable"; reason?: SyncReason };

export type SyncWrite =
  /**
   * `version`: the file's version now, as a listing will show it, and `seq` the listing's sequence number after this write; each
   * null where the backend doesn't say (iCloud).
   */
  | { kind: "ok"; version: string | null; seq: number | null }
  | { kind: "failed" }
  /** The server takes no request now (`SyncReason` `paused`); this device's changes wait. */
  | { kind: "paused" }
  /**
   * The server takes no writes now, but lists and reads go on (the relay's brake at its second step, a day's uploads used up): this
   * device still receives, and its changes wait.
   */
  | { kind: "writes-paused" }
  /** No room for this device's files; they wait until there is. */
  | { kind: "full" }
  /** This device was taken out of the student's devices (`SyncReason` `removed`): nothing more goes. */
  | { kind: "removed" };

export type SyncRead =
  | { kind: "ok"; text: string }
  /** The bytes didn't arrive from the cloud in time; the next sync tries again. */
  | { kind: "pending" }
  | { kind: "missing" }
  | { kind: "failed" }
  /** The backend refuses this device now (`removed`, `paused`): read at the next sync, and the reason is the sync's problem. */
  | { kind: "refused"; reason: SyncReason }
  /**
   * Bytes came, but they aren't this file's (the relay's: a body that doesn't open). They count as read at the file's version, as
   * a file whose text this app can't read does: its device writes it again, and nobody fetches it again until it changes.
   */
  | { kind: "unreadable" }
  /**
   * Bytes in a format a newer app wrote (the relay's: an envelope whose first byte this app doesn't know): left unread, as a
   * file of a newer format version is, and read again once this app is updated.
   */
  | { kind: "newer" };

/** What a backend with a live line (the relay) knows of the student's other devices now. */
export interface LiveState {
  /** The line stands: another device's change is heard at once. False: the sync looks for changes itself now and then. */
  connected: boolean;
  /** How many of the student's other devices have the app open. */
  others: number;
  /** How many uploads this device may still make today, as the last one's answer said; null: not known yet. */
  left: number | null;
  /** The Berlin day `left` is of: the next one has its own. */
  leftOn: IsoDate | null;
}

/**
 * Every call must end within a bounded time, answering `unavailable`, `failed` or `pending` when the cloud doesn't: syncs through
 * all backends run one after another (`SyncLock` in `state/syncLock.ts`), so one call that hangs would hold the other backend's
 * syncs back too. iCloud's reads wait at most their `timeoutMs` and its listing falls back after 15 s; its writes and its
 * availability work on the device's own container. The relay puts a time limit on each of its requests (`services/relay/`).
 */
export interface SyncBackend {
  /**
   * True where each write counts against what the student's plan allows (the relay): a sync that only merged rows this backend's
   * files carry already leaves this device's state file unwritten (the covered state, `covered.ts`), accepting the window
   *): the state file is written after every merge that changed it.
   */
  readonly skipEchoWrites: boolean;
  /**
   * True where each read is a request that may take seconds and a sync's reads end at a time (the relay, `RELAY_TIMING`): files
   * read again at every sync without news of a change (read in part) are read after those that may hold news, or slow reads of
   * them could take the whole time at every sync and keep a changed file from being read for good; and after a read that didn't
   * come the others are still read within that time. Absent (iCloud): the listing's order, and after a read that didn't come
   * only what is already on the device.
   */
  readonly newsFirst?: boolean;
  availability(): Promise<SyncAvailability>;
  /** Every device's files; `since`: the `seq` of the listing this device holds, null for a full one. */
  list(since: number | null): Promise<SyncList>;
  /** One file's text, waiting at most `timeoutMs` for its bytes to come from the cloud. */
  read(file: SyncFile, timeoutMs: number): Promise<SyncRead>;
  /**
   * Replaces a file as a whole, in one step: a reader sees the old file or the new one. One of this device's own, or another
   * device's month file this device carries (`carry.ts`).
   */
  write(device: string, name: string, text: string): Promise<SyncWrite>;
  /** True while the cloud refuses this device's files for lack of space (iCloud storage full). */
  full(device: string): Promise<boolean>;
  /**
   * Files changed while the app runs, this device's own uploads included; `devices` names the folders they are in, null when
   * the cloud didn't say. Returns the unsubscribe.
   */
  onChange(listener: (devices: readonly string[] | null) => void): () => void;
  /**
   * Opens or closes the live line, open while the app is in front and the switch is on; what comes over it is heard by `onChange`
   * and `onLive`. Absent: the backend has none (iCloud, whose own query reports changes).
   */
  live?(on: boolean): void;
  /** Hears each change of `LiveState`. Returns the unsubscribe. */
  onLive?(listener: (state: LiveState) => void): () => void;
  /**
   * What the backend deletes on its server for this device whatever its switch says, at launch and in the foreground outside demo
   * mode: the relay's device that an earlier install left in the Keychain. Bounded like every call.
   * Absent: nothing (iCloud).
   */
  cleanUp?(): Promise<void>;
}
