/**
 * Android's `AppFileSystem` (`expoFiles.ts` on iOS): the student's folder (`Documents/…`) is the folder the student picked, reached
 * through the document-files module (`documentFiles.android.ts`), where a location is the path inside it. `tmp/…`, the downloads in
 * flight, is a folder in the app's cache that expo-file-system serves, as on iOS; a finished download moves from there into the
 * folder (`place` copies it in under a hidden name and renames it into place).
 *
 * There is one place for the files on Android: `Device/…` names the same folder as `Documents/…`, and there is no `iCloud/…`.
 * `uri` gives a file's content URI in the picked tree (the counterpart of iOS's `file://` URI, for opening and sharing), or "" while
 * the folder isn't known yet.
 */
import { Directory, Paths } from "expo-file-system";
import type { AndroidStudentFolder } from "./documentFiles.android";
import type { ExpoFilesOptions } from "./expoFiles";
import { createTmpFiles, encodeSegments, withSlash } from "./expoTmpFiles";
import { LOCAL_WAIT_MS, type AppFileSystem } from "./files";

export type { ExpoFilesOptions } from "./expoFiles";

const STUDENT_TOPS = new Set(["Documents", "Device"]);

/** `Documents/a/b` → `a/b`, `Documents` → "" (the folder itself); null for `tmp/…`. Anything else throws. */
export function folderLocation(path: string): string | null {
  const slash = path.indexOf("/");
  const top = slash < 0 ? path : path.slice(0, slash);
  if (top === "tmp") return null;
  if (top === "iCloud") throw new Error("iCloud Drive is off");
  if (!STUDENT_TOPS.has(top)) throw new Error("Path outside Documents/, Device/ and tmp/");
  return slash < 0 ? "" : path.slice(slash + 1);
}

/**
 * The content URI of a location in a tree of Android's file-system provider (`DocumentsContract.buildDocumentUriUsingTree`):
 * the tree's document id is "<volume>:<path>", and an item's id adds its path below it.
 */
export function contentUri(treeUri: string, location: string): string {
  const marker = "/tree/";
  const at = treeUri.indexOf(marker);
  if (at < 0) return "";
  const rootId = decodeURIComponent(treeUri.slice(at + marker.length));
  const id = location === "" ? rootId : rootId.endsWith(":") ? rootId + location : `${rootId}/${location}`;
  return `${treeUri}/document/${encodeURIComponent(id)}`;
}

function isAndroidFolder(folder: ExpoFilesOptions["folder"]): folder is AndroidStudentFolder {
  return "readBytes" in folder && "stat" in folder && "treeUri" in folder;
}

export function createExpoFiles(options: ExpoFilesOptions): AppFileSystem {
  const { folder } = options;
  if (!isAndroidFolder(folder)) throw new Error("Android's files need the document-files module's Android half");
  return createAndroidFiles(folder, Paths.cache.uri);
}

/** `cacheUri`: the app's cache folder as a `file://` URI; `tmp/…` lives below it. */
export function createAndroidFiles(folder: AndroidStudentFolder, cacheUri: string): AppFileSystem {
  const tmpUri = (path: string) => withSlash(cacheUri) + encodeSegments(path);
  const tmp = createTmpFiles(tmpUri);
  const assertTmp = (path: string, what: string) => {
    if (folderLocation(path) !== null) throw new Error(`${what} outside tmp/`);
  };

  return {
    uri(path) {
      const location = folderLocation(path);
      if (location === null) return tmpUri(path);
      const tree = folder.treeUri();
      return tree ? contentUri(tree, location) : "";
    },
    // One place for the files on Android: nothing to point elsewhere.
    setDocumentsRoot: () => undefined,
    async ensureLocal(path, timeoutMs) {
      const location = folderLocation(path);
      if (location !== null) return folder.ensureLocal(location, timeoutMs ?? LOCAL_WAIT_MS);
      return tmp.exists(path) ? "local" : "missing";
    },
    async list(path) {
      const location = folderLocation(path);
      if (location !== null) return folder.list(location);
      const directory = new Directory(tmpUri(path));
      if (!directory.exists) return null;
      return directory
        .list()
        .map((entry) => ({ name: entry.name, directory: entry instanceof Directory }))
        .filter((entry) => !entry.name.startsWith("."))
        .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    },
    async addFile(fromUri, to) {
      const location = folderLocation(to);
      if (location === null) throw new Error("addFile outside the student's folder");
      // The check for a file there and the move are one step in the module.
      await folder.placeNew(fromUri, location);
    },
    async exists(path) {
      const location = folderLocation(path);
      return location !== null ? (await folder.info(location)) !== null : tmp.exists(path);
    },
    async mkdir(path) {
      const location = folderLocation(path);
      if (location !== null) await folder.makeDirectory(location);
      else tmp.mkdir(path);
    },
    async move(from, to) {
      const source = folderLocation(from);
      const target = folderLocation(to);
      if (source === null && target === null) return tmp.move(from, to);
      // The module moves inside the folder or copies a file of the app's storage in; nothing leaves the folder this way.
      if (target === null) throw new Error("move out of the student's folder");
      await folder.place(source ?? tmpUri(from), target);
    },
    // A download's move only copies it into the picked folder: no mark, and a folder in shared storage is outside Auto Backup.
    // A file kept in place there needs nothing more.
    adopt: async () => undefined,
    async remove(path) {
      const location = folderLocation(path);
      if (location !== null) await folder.remove(location);
      else tmp.remove(path);
    },
    async size(path) {
      const location = folderLocation(path);
      return location !== null ? ((await folder.info(location))?.size ?? null) : tmp.size(path);
    },
    async modifiedAt(path) {
      const location = folderLocation(path);
      return location !== null ? ((await folder.info(location))?.modifiedAt ?? null) : tmp.modifiedAt(path);
    },
    async hashFile(path) {
      const location = folderLocation(path);
      return location !== null ? folder.sha256(location) : tmp.hashFile(path);
    },
    async stat(path) {
      const location = folderLocation(path);
      return location !== null ? folder.stat(location) : tmp.stat(path);
    },
    async readBytes(path) {
      const location = folderLocation(path);
      return location !== null ? folder.readBytes(location) : tmp.readBytes(path);
    },
    async writeBytes(path, bytes) {
      assertTmp(path, "writeBytes");
      await tmp.writeBytes(path, bytes);
    },
    async openWriter(path) {
      assertTmp(path, "openWriter");
      return tmp.openWriter(path);
    },
    async removeEmptyDirectory(path) {
      const location = folderLocation(path);
      if (location !== null) await folder.removeEmptyDirectory(location);
      else tmp.removeEmptyDirectory(path);
    },
    removeTree: async (path) => tmp.removeTree(path),
  };
}
