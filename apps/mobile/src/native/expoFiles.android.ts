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
import { Directory, File, FileMode, Paths } from "expo-file-system";
import type { AndroidStudentFolder } from "./documentFiles.android";
import type { ExpoFilesOptions } from "./expoFiles";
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

const withSlash = (base: string) => (base.endsWith("/") ? base : `${base}/`);
const encodeSegments = (path: string) => path.split("/").map(encodeURIComponent).join("/");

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
  const ensureParent = (path: string) => {
    const parent = path.slice(0, Math.max(0, path.lastIndexOf("/")));
    if (parent) new Directory(tmpUri(parent)).create({ intermediates: true, idempotent: true });
  };
  const tmpOnly = (path: string, what: string) => {
    if (folderLocation(path) !== null) throw new Error(`${what} outside tmp/`);
    return tmpUri(path);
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
      return Paths.info(tmpUri(path)).exists ? "local" : "missing";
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
      return location !== null ? (await folder.info(location)) !== null : Paths.info(tmpUri(path)).exists;
    },
    async mkdir(path) {
      const location = folderLocation(path);
      if (location !== null) await folder.makeDirectory(location);
      else new Directory(tmpUri(path)).create({ intermediates: true, idempotent: true });
    },
    async move(from, to) {
      const source = folderLocation(from);
      const target = folderLocation(to);
      if (source === null && target === null) {
        ensureParent(to);
        await new File(tmpUri(from)).move(new File(tmpUri(to)), { overwrite: true });
        return;
      }
      // The module moves inside the folder or copies a file of the app's storage in; nothing leaves the folder this way.
      if (target === null) throw new Error("move out of the student's folder");
      await folder.place(source ?? tmpUri(from), target);
    },
    // A download's move only copies it into the picked folder: no mark, and a folder in shared storage is outside Auto Backup.
    // A file kept in place there needs nothing more.
    adopt: async () => undefined,
    async remove(path) {
      const location = folderLocation(path);
      if (location !== null) {
        await folder.remove(location);
        return;
      }
      const file = new File(tmpUri(path));
      if (file.exists) file.delete();
    },
    async size(path) {
      const location = folderLocation(path);
      if (location !== null) return (await folder.info(location))?.size ?? null;
      const file = new File(tmpUri(path));
      return file.exists ? file.size : null;
    },
    async modifiedAt(path) {
      const location = folderLocation(path);
      if (location !== null) return (await folder.info(location))?.modifiedAt ?? null;
      const file = new File(tmpUri(path));
      return file.exists ? (file.modificationTime ?? null) : null;
    },
    async hashFile(path) {
      const location = folderLocation(path);
      if (location !== null) return folder.sha256(location);
      return (await new File(tmpUri(path)).digest("SHA-256")).toLowerCase();
    },
    async stat(path) {
      const location = folderLocation(path);
      if (location !== null) return folder.stat(location);
      const file = new File(tmpUri(path));
      return file.exists ? { size: file.size, modifiedAt: file.modificationTime ?? null } : null;
    },
    async readBytes(path) {
      const location = folderLocation(path);
      return location !== null ? folder.readBytes(location) : new File(tmpUri(path)).bytes();
    },
    async writeBytes(path, bytes) {
      const uri = tmpOnly(path, "writeBytes");
      ensureParent(path);
      const file = new File(uri);
      file.create({ overwrite: true });
      await file.write(bytes);
    },
    async openWriter(path) {
      const uri = tmpOnly(path, "openWriter");
      ensureParent(path);
      const file = new File(uri);
      file.create({ overwrite: true });
      // One open handle for the whole download, not an open, seek and close per chunk; after close a late chunk throws.
      const handle = file.open(FileMode.WriteOnly);
      return {
        write: (bytes) => handle.writeBytes(bytes),
        close: async () => handle.close(),
      };
    },
    async removeEmptyDirectory(path) {
      const location = folderLocation(path);
      if (location !== null) {
        await folder.removeEmptyDirectory(location);
        return;
      }
      const directory = new Directory(tmpUri(path));
      if (directory.exists && directory.list().length === 0) directory.delete();
    },
    async removeTree(path) {
      if (!path.startsWith("tmp/")) throw new Error("removeTree outside tmp/");
      const directory = new Directory(tmpUri(path));
      if (directory.exists) directory.delete();
    },
  };
}
