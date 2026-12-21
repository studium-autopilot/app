/**
 * Android's side of `documentFiles.ts`: the document-files module's Android half, the student's folder through the Storage Access
 * Framework (`modules/document-files/android`). The student picks a folder on the device (`folderChoice.android.ts`), suggested as
 * "Documents/Studium Autopilot", and the app keeps its grant; other apps open the files there in place, and uninstalling the app
 * leaves them. Locations are paths relative to that folder, "" for the folder itself: a SAF tree has no file paths
 * (`expoFiles.android.ts` maps `Documents/…` onto them).
 *
 * Opening and sharing hand a file to another app by its own content URI with the intent's grant, never a copy (`openInApp`,
 * `shareTogether`; the module's `Handing.kt`): a document in the picked folder, or a Postfach attachment through the module's
 * provider of the attachments folder alone.
 *
 * PDF page text comes from PDFium, Android's own or the module's bundled copy (`PageTexts.kt`), behind the iOS contract.
 *
 * What Android has no counterpart for stays as in a binary without it: no iCloud Drive (`iCloudDrive` null) and no backup exclusion
 * (the picked folder is never in the app's backup, so `excludeFromBackup` does nothing).
 */
import { requireOptionalNativeModule } from "expo";
import type { DeviceMarker, FolderEntry, FolderItem, ICloudDrive, LocalState, StudentFolder } from "./documentFiles";
import type { FolderChoice, FolderState, PickResult } from "./folderChoice";

export type { DeviceMarker, FolderEntry, FolderItem, ICloudDrive, LocalState, StudentFolder } from "./documentFiles";

interface AndroidDocumentFilesModule {
  pickFolder(): Promise<PickResult>;
  folder(): Promise<FolderState>;
  removeLeftovers(): Promise<{ removed: number; restored: number }>;
  hasDeviceMarker(): Promise<boolean>;
  setDeviceMarker(): Promise<boolean>;
  info(location: string): Promise<FolderItem | null>;
  stat(location: string): Promise<{ size: number | null; modifiedAt: number | null } | null>;
  ensureLocal(location: string, timeoutMs: number): Promise<LocalState>;
  makeDirectory(location: string): Promise<void>;
  place(from: string, to: string): Promise<void>;
  /** Missing in binaries before it came; `placeNew` below then checks first, a step apart. */
  placeNew?(from: string, to: string): Promise<void>;
  remove(location: string): Promise<void>;
  removeEmptyDirectory(location: string): Promise<void>;
  list(location: string): Promise<FolderEntry[] | null>;
  sha256(location: string): Promise<string>;
  readBytes(location: string): Promise<Uint8Array>;
  openDocument(uri: string): Promise<"opened" | "missing" | "unsupported">;
  shareFiles(uris: string[]): Promise<boolean>;
  pageTexts(uri: string): Promise<string[] | null>;
}

/** The iOS module's folder operations, plus the two Android reads expo-file-system can't do on a tree's content URIs. */
export interface AndroidStudentFolder extends StudentFolder {
  stat(location: string): Promise<{ size: number | null; modifiedAt: number | null } | null>;
  readBytes(location: string): Promise<Uint8Array>;
  /** The picked folder's tree URI while it is ready, for content URIs of its files; null before `state` or a pick found it. */
  treeUri(): string | null;
}

/** The picked folder is shared storage, never part of the app's backup: nothing to exclude. */
export async function excludeFromBackup(_locations: readonly string[]): Promise<void> {}

export const iCloudDrive: ICloudDrive | null = null;

export function androidDocumentFiles(native: AndroidDocumentFilesModule): {
  studentFolder: AndroidStudentFolder;
  deviceMarker: DeviceMarker;
  folderChoice: FolderChoice;
  /** The sweep, also at start before anything asks: the file is back in the Files app before the first operation. */
  sweep: () => Promise<void>;
  openInApp: OpenInApp;
  shareTogether: (uris: readonly string[]) => Promise<boolean>;
} {
  let tree: string | null = null;
  const remember = <T extends FolderState | PickResult>(result: T): T => {
    if (result.kind === "ready" || result.kind === "picked") tree = result.uri;
    else if (result.kind === "lost" || result.kind === "none") tree = null;
    return result;
  };
  /**
   * The sweep of what a killed run left under hidden names (`removeLeftovers`), once per start and per picked folder, before any
   * other operation in the folder: a run killed between "old file hidden" and "new file named" leaves the student's file only
   * under a hidden name, and the launch's checks and the first sync must find it back in place, never take it for deleted.
   * Without a folder it fails like every operation would and runs again before the next one; any other failure is left for the
   * next start, so a leftover the provider won't touch never stops the app.
   */
  let swept: Promise<void> | null = null;
  const sweep = (): Promise<void> =>
    (swept ??= native.removeLeftovers().then(
      () => undefined,
      (error: unknown) => {
        if ((error as { code?: unknown } | null)?.code === "ERR_NO_FOLDER") swept = null;
      },
    ));
  const afterSweep =
    <A extends unknown[], R>(operation: (...args: A) => Promise<R>) =>
    async (...args: A): Promise<R> => {
      await sweep();
      return operation(...args);
    };
  const folderChoice: FolderChoice = {
    state: async () => remember(await native.folder()),
    pick: async () => {
      const picked = remember(await native.pickFolder());
      // Another folder, or the same one again after a reinstall: swept before its first operation.
      if (picked.kind === "picked") swept = null;
      return picked;
    },
  };
  return {
    folderChoice,
    sweep,
    openInApp: async (uri) => {
      try {
        return await native.openDocument(uri);
      } catch (error) {
        // The folder's grant is gone: the file isn't reachable on this device. Anything else (a refused URI) opens nothing.
        return (error as { code?: unknown } | null)?.code === "ERR_NO_FOLDER" ? "missing" : "unsupported";
      }
    },
    shareTogether: (uris) => native.shareFiles([...uris]),
    studentFolder: {
      treeUri: () => tree,
      info: afterSweep((location: string) => native.info(location)),
      stat: afterSweep((location: string) => native.stat(location)),
      ensureLocal: afterSweep((location: string, timeoutMs: number) => native.ensureLocal(location, timeoutMs)),
      makeDirectory: afterSweep((location: string) => native.makeDirectory(location)),
      place: afterSweep((from: string, to: string) => native.place(from, to)),
      placeNew: afterSweep(async (from: string, to: string) => {
        if (native.placeNew) return native.placeNew(from, to);
        if (await native.info(to)) throw new Error("placeNew: the name is taken");
        await native.place(from, to);
      }),
      remove: afterSweep((location: string) => native.remove(location)),
      removeEmptyDirectory: afterSweep((location: string) => native.removeEmptyDirectory(location)),
      list: afterSweep((location: string) => native.list(location)),
      sha256: afterSweep((location: string) => native.sha256(location)),
      readBytes: afterSweep(async (location: string) => new Uint8Array(await native.readBytes(location))),
    },
    // The marker file alone says whether this is another container (it is app-private, readable without the folder's grant), so a
    // restored database takes its new id at its first launch. Only the files' check waits for the folder (`folder`).
    deviceMarker: {
      present: () => native.hasDeviceMarker(),
      set: () => native.setDeviceMarker(),
      folder: async () => {
        const state = await folderChoice.state();
        return state.kind === "ready" ? state.uri : null;
      },
    },
  };
}

const native = requireOptionalNativeModule<AndroidDocumentFilesModule>("DocumentFiles");
const bound = native ? androidDocumentFiles(native) : null;
// At every start, the background task's too: a launch that touches no file (a refresh not due yet) still puts a hidden file back.
void bound?.sweep();

export const studentFolder: AndroidStudentFolder | null = bound?.studentFolder ?? null;
export const deviceMarker: DeviceMarker | null = bound?.deviceMarker ?? null;
export const folderChoice: FolderChoice | null = bound?.folderChoice ?? null;

/**
 * Opens a file (a document's content URI, an attachment's `file://` URI) in the app the student picks or set for its type:
 * "missing" when it isn't there, "unsupported" when no app on the device opens its type. Null without the module.
 */
export type OpenInApp = (uri: string) => Promise<"opened" | "missing" | "unsupported">;
export const openInApp: OpenInApp | null = bound?.openInApp ?? null;

/** The system's share sheet with all the files at once (`ACTION_SEND_MULTIPLE`); true once it is up. Null without the module. */
export const shareTogether: ((uris: readonly string[]) => Promise<boolean>) | null = bound?.shareTogether ?? null;

/** As on iOS (`documentFiles.ts`): `location` is the file's URI; a missing, locked or unreadable file, or a throw, is "unavailable". */
export async function pageTexts(location: string): Promise<string[] | "unavailable"> {
  if (!native) return "unavailable";
  try {
    return (await native.pageTexts(location)) ?? "unavailable";
  } catch {
    return "unavailable";
  }
}
