/**
 * The mirror's state on this device (device value `mirror`, docs/mirror.md): the student's switch and consent, the server's
 * address and user name, and what this device knows the server holds. The password is in the Keychain (`keychain.ts`), never
 * here: these values reach the snapshot's builder and the device's database.
 */

/** Why the last push stopped; `unreachable` only waits (offline, eduVPN on for a tailnet server, a certificate iOS refused). */
export type MirrorProblem = "unreachable" | "login" | "server" | "full" | "other-device" | "app";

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
  /** Hashes of files the student changed, by document id, with the size and time they had when hashed: read once per change. */
  hashes: Readonly<Record<string, { size: number; modifiedAt: number; sha256: string }>>;
  /** Files the manifest names, and the files to mirror, after the last push. */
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
  "foldersAt" | "known" | "manifestSha" | "files" | "completeAt" | "problem" | "takeOver"
> = {
  foldersAt: null,
  known: [],
  manifestSha: null,
  files: 0,
  completeAt: null,
  problem: null,
  takeOver: false,
};
