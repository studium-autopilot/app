/**
 * The document sync's native help (`modules/document-files`): the student's folder on the device or in iCloud Drive, PDF page
 * text through PDFKit for "neue Fassung · S. 5–7", the backup exclusion of downloaded files, and the device marker that tells a
 * fresh or restored container. Locations are `file://` URIs or absolute paths; the sync names files relative to the container,
 * so the data layer passes `files.uri(path)`. A build without the module (tests) has none of it: page texts are "unavailable",
 * and `deviceMarker`, `studentFolder` and `iCloudDrive` are null.
 */
import { requireOptionalNativeModule } from "expo";

interface DocumentFilesModule {
  pageTexts(location: string): Promise<string[] | null>;
  excludeFromBackup(locations: string[]): Promise<number>;
  hasDeviceMarker(): Promise<boolean>;
  setDeviceMarker(): Promise<boolean>;
  iCloudDocuments(): Promise<{ uri: string; account: string } | null>;
  waitForICloudListing(timeoutMs: number): Promise<boolean>;
  uploadProblem(root: string): Promise<"quota" | null>;
  info(location: string): Promise<FolderItem | null>;
  ensureLocal(location: string, timeoutMs: number): Promise<LocalState>;
  makeDirectory(location: string): Promise<void>;
  place(from: string, to: string): Promise<void>;
  /** Missing in binaries before it came; `studentFolder.placeNew` then checks first, a step apart. */
  placeNew?(from: string, to: string): Promise<void>;
  remove(location: string): Promise<void>;
  removeEmptyDirectory(location: string): Promise<void>;
  list(location: string): Promise<FolderEntry[] | null>;
  sha256(location: string): Promise<string>;
  /** Runtime 3 on; missing in older binaries. */
  shareFiles?(locations: string[]): Promise<boolean>;
}

/** A file or folder in the student's folder; `local` is false while an evicted iCloud file's bytes are only in iCloud. */
export interface FolderItem {
  directory: boolean;
  size?: number;
  /** Milliseconds since 1970. */
  modifiedAt?: number;
  local: boolean;
}

/** "pending": iCloud is still downloading it; "failed": iCloud reported an error. */
export type LocalState = "local" | "missing" | "pending" | "failed";

/** An entry of a folder; an evicted iCloud file appears under its own name. Hidden entries are left out. */
export interface FolderEntry {
  name: string;
  directory: boolean;
}

const native = requireOptionalNativeModule<DocumentFilesModule>("DocumentFiles");

/**
 * Text of each page in order; a page without a text layer (a scan) is "". A missing file, a PDF that needs a password or a file
 * that isn't a PDF gives "unavailable". Runs off the main thread.
 */
export async function pageTexts(location: string): Promise<string[] | "unavailable"> {
  if (!native) return "unavailable";
  try {
    return (await native.pageTexts(location)) ?? "unavailable";
  } catch {
    return "unavailable";
  }
}

/** Keeps downloaded files out of iCloud backup: the sync can fetch them again. */
export async function excludeFromBackup(locations: readonly string[]): Promise<void> {
  if (native && locations.length > 0) await native.excludeFromBackup([...locations]);
}

export interface DeviceMarker {
  /** False in a container that was just installed or restored from a backup. */
  present(): Promise<boolean>;
  /** Resolves false when it couldn't be written; the app then checks again at the next launch. */
  set(): Promise<boolean>;
  /**
   * The folder the downloaded files are in while it can be read, null while it can't; absent where it is always the same and
   * readable (iOS's own container). On Windows the student can move it, and its drive can be unplugged; undefined until they did. Android's picked folder can't be read until the student picks it again after a restore or a
   * reinstall (`adoptContainer`), and another folder picked holds other files (`settleContainer`).
   */
  folder?(): Promise<string | null | undefined>;
}

export const deviceMarker: DeviceMarker | null = native
  ? { present: () => native.hasDeviceMarker(), set: () => native.setDeviceMarker() }
  : null;

/**
 * File operations in the student's folder, with file coordination: other apps work on the same files. `place` moves a file or
 * folder and replaces a file at the target in one step; `placeNew` moves a file only where nothing is, an evicted iCloud file's
 * placeholder included, and throws otherwise, checking and moving in one coordinated step; `remove` deletes a file, its iCloud
 * placeholder or a folder.
 */
export interface StudentFolder {
  info(location: string): Promise<FolderItem | null>;
  ensureLocal(location: string, timeoutMs: number): Promise<LocalState>;
  makeDirectory(location: string): Promise<void>;
  place(from: string, to: string): Promise<void>;
  placeNew(from: string, to: string): Promise<void>;
  remove(location: string): Promise<void>;
  removeEmptyDirectory(location: string): Promise<void>;
  list(location: string): Promise<FolderEntry[] | null>;
  sha256(location: string): Promise<string>;
}

export const studentFolder: StudentFolder | null = native
  ? {
      info: (location) => native.info(location),
      ensureLocal: (location, timeoutMs) => native.ensureLocal(location, timeoutMs),
      makeDirectory: (location) => native.makeDirectory(location),
      place: (from, to) => native.place(from, to),
      placeNew: async (from, to) => {
        if (native.placeNew) return native.placeNew(from, to);
        if (await native.info(to)) throw new Error("placeNew: the name is taken");
        await native.place(from, to);
      },
      remove: (location) => native.remove(location),
      removeEmptyDirectory: (location) => native.removeEmptyDirectory(location),
      list: (location) => native.list(location),
      sha256: (location) => native.sha256(location),
    }
  : null;

/** The app's folder in iCloud Drive ("iCloud Drive › Studium Autopilot"). */
export interface ICloudDrive {
  /** Its file URI and a key for the iCloud account; null while nobody is signed in to iCloud or iCloud Drive is off for the app. */
  folder(): Promise<{ uri: string; account: string } | null>;
  /** Waits at most `timeoutMs` until iCloud has listed the folder, so files from other devices are seen first; false on timeout. */
  listed(timeoutMs: number): Promise<boolean>;
  /** "quota" while iCloud refuses to upload a file under `uri` because the student's iCloud storage is full. */
  uploadProblem(uri: string): Promise<"quota" | null>;
}

export const iCloudDrive: ICloudDrive | null = native
  ? {
      folder: () => native.iCloudDocuments(),
      listed: (timeoutMs) => native.waitForICloudListing(timeoutMs),
      uploadProblem: (uri) => native.uploadProblem(uri),
    }
  : null;

/**
 * Several documents in one share sheet, so GoodNotes imports a module's new slides in one go (one "Importieren" for all). Resolves
 * true when the student picked a target. Null in binaries before runtime 3: the caller then shares them one after the other.
 */
const shareFiles = native?.shareFiles ? native.shareFiles.bind(native) : null;
export const shareTogether = shareFiles
  ? (locations: readonly string[]): Promise<boolean> => shareFiles([...locations])
  : null;
