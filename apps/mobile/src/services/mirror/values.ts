/**
 * The mirror's state on this device (device value `mirror`): the student's switch and consent, the server's
 * address and user name, and what this device knows the server holds. The password is in the Keychain (`keychain.ts`), never
 * here: these values reach the snapshot's builder and the device's database.
 */

import type { ManifestFile, MirrorMine, MirrorUnnamed } from "@studium-autopilot/uni";

/** Why the last push stopped; `unreachable` only waits (offline, eduVPN on for a tailnet server, a certificate iOS refused). */
export type MirrorProblem = "unreachable" | "login" | "server" | "full" | "other-device" | "app";

export interface FileHash {
  size: number;
  modifiedAt: number;
  sha256: string;
  downloadedAt?: number;
}

export interface MirrorValues {
  /** Einstellungen › Unterlagen und Daten › Eigener Server: on only after the consent. */
  on: boolean;
  /** When the student agreed to the consent; null: never, or since "Server entfernen". */
  consentedAt: number | null;
  /** The folder's URL as `parseMirrorAddress` gave it; null before setup. */
  address: string | null;
  user: string | null;
  /** This device's mark in the manifest: a manifest with another one was written by another device, which a push leaves alone. */
  writer: string | null;
  /** The address `studium-autopilot/` and `blobs/` were made on, so MKCOL goes once. */
  foldersAt: string | null;
  /** Blobs the server holds as far as this device knows (uploaded, or found by a HEAD). */
  known: readonly string[];
  /** SHA-256 of the manifest last written; a server's manifest that differs makes the next push check every blob again. */
  manifestSha: string | null;
  /** SHA-256 of what this device had at the last push that ended well: while it has the same, a push sends nothing. */
  treeSha: string | null;
  /** Blobs the last manifests took off the server that are still to be deleted there. */
  drops: readonly string[];
  /** Uploads on their way or up that no manifest names yet: what became of them is settled by the next one. */
  unnamed: readonly MirrorUnnamed[];
  /** What the manifest last sent names: should it be cut off on its way, nothing else knows the files only the server has. */
  named: readonly ManifestFile[];
  /**
   * The sizes a server names that tells false ones, by blob: what it said after it took the file whole. Another one than this
   * is a part, as anywhere else. `UNASKED` (`answers.ts`): it took the file, and what it says of it isn't known yet.
   */
  oddSizes: Readonly<Record<string, number>>;
  /** The annotated files this device put there (`mirrorKeep.ts`), from the folder `place` only. */
  mine: MirrorMine;
  /** The folder `mine` is about (`placeOf`): in another one, the same download's file holds other notes. */
  place: string | null;
  /**
   * Hashes of files the student changed, by document id, with the size and time they had when hashed: read once per change. Each
   * counts only for the download it was made of (absent in those from before that was kept, which only the size and time place).
   */
  hashes: Readonly<Record<string, FileHash>>;
  /** Files the manifest names, and those with the ones still to go, after the last push. */
  files: number;
  total: number;
  /** The last push after which the server held every file; null before. */
  completeAt: number | null;
  /** The last answer from the server. */
  contactAt: number | null;
  problem: MirrorProblem | null;
  /** "Dieses Gerät übernehmen": the next push writes over another device's manifest. */
  takeOver: boolean;
}

export const NO_MIRROR: MirrorValues = {
  on: false,
  consentedAt: null,
  address: null,
  user: null,
  writer: null,
  foldersAt: null,
  known: [],
  manifestSha: null,
  treeSha: null,
  drops: [],
  unnamed: [],
  named: [],
  oddSizes: {},
  mine: {},
  place: null,
  hashes: {},
  files: 0,
  total: 0,
  completeAt: null,
  contactAt: null,
  problem: null,
  takeOver: false,
};

/** What the server's copy is forgotten as, after "Auf dem Server löschen" or another address: the next push starts empty. */
export const FRESH_SERVER: Pick<
  MirrorValues,
  | "foldersAt"
  | "known"
  | "manifestSha"
  | "treeSha"
  | "drops"
  | "unnamed"
  | "named"
  | "oddSizes"
  | "mine"
  | "files"
  | "completeAt"
  | "problem"
  | "takeOver"
> = {
  foldersAt: null,
  known: [],
  manifestSha: null,
  treeSha: null,
  drops: [],
  unnamed: [],
  named: [],
  oddSizes: {},
  mine: {},
  files: 0,
  completeAt: null,
  problem: null,
  takeOver: false,
};
