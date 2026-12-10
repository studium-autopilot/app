/**
 * The file system the data layer uses: the document sync's `FileSystem` (paths relative to the app container, "/" separated,
 * `Documents/…` for the student's folder and `tmp/…` for downloads in flight) plus what the app itself needs. Implemented with
 * the document-files module and expo-file-system on the device (`expoFiles.ts`) and with Node in tests (`testing/nodeFiles.ts`).
 *
 * The student's folder is the app's Documents folder on the device or its folder in iCloud Drive, as the student chose
 * (`services/documentStorage.ts`); `Documents/…` points at the one in use. A file iOS evicted from iCloud Drive to save space
 * exists; its size, time and hash download it first and throw when it doesn't arrive in time.
 */
import type { ByteWriter, FileSystem } from "@studium-autopilot/uni";
import type { FolderEntry, LocalState } from "./documentFiles";

export type StorageRoot = "device" | "icloud";

export interface AppFileSystem extends FileSystem {
  /** `file://` URI of a path, for QuickLook and the share sheet. */
  uri(path: string): string;
  /**
   * The whole file's bytes; an evicted iCloud file downloads first. For the mirror's uploads (docs/mirror.md), which name what
   * they send by the hash of these very bytes: a file changed while it is read is sent under its new hash, never a wrong one.
   */
  readBytes(path: string): Promise<Uint8Array>;
  /**
   * Size and time of a file without downloading it from iCloud: null for no file (or a folder); both null for an evicted file
   * whose placeholder doesn't tell them.
   */
  stat(path: string): Promise<{ size: number | null; modifiedAt: number | null } | null>;
  /** Writes a whole file under `tmp/` (parents created), e.g. a demo download. */
  writeBytes(path: string, bytes: Uint8Array): Promise<void>;
  /** A file under `tmp/` written in chunks (the transport streams downloads into it). */
  openWriter(path: string): Promise<ByteWriter>;
  /**
   * Deletes a directory under `tmp/` with everything in it; nothing when it is missing. Anything else throws: `Documents/` is the
   * student's folder too, and only the sync's own files leave it (`removeDownloads`).
   */
  removeTree(path: string): Promise<void>;
  /** Downloads a file iOS evicted from iCloud Drive, waiting at most `timeoutMs`; files on the device are "local" at once. */
  ensureLocal(path: string, timeoutMs?: number): Promise<LocalState>;
  /** Entries of a directory (hidden ones left out, an evicted file under its own name); null when it doesn't exist. */
  list(path: string): Promise<FolderEntry[] | null>;
  /**
   * Moves a file from outside the container (the document picker's copy, a `file://` URI) into the student's folder as their own:
   * never onto anything there, and unlike a download it stays in the device's backup, being the only copy.
   */
  addFile(fromUri: string, to: string): Promise<void>;
  /**
   * Where `Documents/…` points. `Device/…` always names the app's Documents folder and `iCloud/…` its folder in iCloud Drive
   * (`iCloudUri`, null while iCloud Drive is off), for moving the files from one to the other.
   */
  setDocumentsRoot(root: StorageRoot, iCloudUri: string | null): void;
}

/** How long size, time and hash wait for an evicted iCloud file before they give up (the sync tries again later). */
export const LOCAL_WAIT_MS = 60_000;
