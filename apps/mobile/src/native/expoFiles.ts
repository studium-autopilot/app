/**
 * `AppFileSystem` on the document-files module and expo-file-system. The student's folder (`Documents/…`, `Device/…`,
 * `iCloud/…`) goes through the module: its operations are coordinated with the other apps working on the same files, replace a
 * file in one step, and handle files iOS evicted from iCloud Drive. `tmp/…` is a folder in Caches, which iOS may purge and never
 * backs up: the right place for downloads that are moved into the student's folder once accepted; expo-file-system serves it.
 *
 * Backup: Apple's storage rules want re-downloadable files excluded from iCloud backup. expo-file-system has no API for the
 * flag, so `excludeFromBackup` (`documentFiles.ts`) marks every download the sync moves into the device's Documents folder or
 * keeps in place there (`adopt`); files the student puts there through the Files app stay in the backup, and iCloud Drive isn't part of the backup anyway. The database
 * is not affected: it lives in Library/Application Support and is backed up on purpose (`data/expoDb.ts`).
 */
import { Directory, File, FileMode, Paths } from "expo-file-system";
import type { StudentFolder } from "./documentFiles";
import { LOCAL_WAIT_MS, type AppFileSystem, type StorageRoot } from "./files";

export interface ExpoFilesOptions {
  folder: StudentFolder;
  /** Marks downloaded files as excluded from backup. */
  excludeFromBackup?: (uris: readonly string[]) => Promise<void>;
}

export interface ContainerRoots {
  /** Where `Documents/…` points: `device` or `iCloud`. */
  documents: string;
  device: string;
  iCloud: string | null;
  cache: string;
}

function encodeSegments(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

const withSlash = (base: string) => (base.endsWith("/") ? base : `${base}/`);

/** The root a path's first segment names; undefined for any other name (no lookup on an object, whose prototype has names too). */
function rootOf(top: string, roots: ContainerRoots): string | null | undefined {
  switch (top) {
    case "Documents":
      return roots.documents;
    case "Device":
      return roots.device;
    case "iCloud":
      return roots.iCloud;
    case "tmp":
      return `${withSlash(roots.cache)}tmp`;
    default:
      return undefined;
  }
}

/**
 * A segment that would leave its folder or name another file once the URI is read: empty, `.`, `..`, a backslash (a separator
 * to some readers) or a control character. Names from ILIAS reach paths, so this holds whatever a course calls its files.
 */
// eslint-disable-next-line no-control-regex -- control characters are what this refuses
const badSegment = (segment: string) => segment === "" || segment === "." || segment === ".." || /[\\\x00-\x1f\x7f]/.test(segment);

/** Relative container path → file:// URI. Only the roots the sync and the storage switch use are allowed, and only below them. */
export function containerUri(path: string, roots: ContainerRoots): string {
  const slash = path.indexOf("/");
  const top = slash < 0 ? path : path.slice(0, slash);
  const rest = slash < 0 ? "" : path.slice(slash + 1);
  const base = rootOf(top, roots);
  if (base === undefined) throw new Error("Path outside Documents/, Device/, iCloud/ and tmp/");
  if (base === null) throw new Error("iCloud Drive is off");
  if (rest && rest.split("/").some(badSegment)) throw new Error("Path with an empty, dot or unsafe segment");
  return withSlash(base) + (rest ? encodeSegments(rest) : "");
}

const isStudentPath = (path: string) => !(path === "tmp" || path.startsWith("tmp/"));

export function createExpoFiles(options: ExpoFilesOptions): AppFileSystem {
  const { folder } = options;
  let active: StorageRoot = "device";
  let iCloud: string | null = null;
  const roots = (): ContainerRoots => ({
    documents: active === "icloud" && iCloud ? iCloud : Paths.document.uri,
    device: Paths.document.uri,
    iCloud,
    cache: Paths.cache.uri,
  });
  const uri = (path: string) => containerUri(path, roots());
  const onDevice = (path: string) => path.startsWith("Device/") || (path.startsWith("Documents/") && roots().documents === Paths.document.uri);
  const ensureParent = (path: string) => {
    const parent = path.slice(0, Math.max(0, path.lastIndexOf("/")));
    if (parent) new Directory(uri(parent)).create({ intermediates: true, idempotent: true });
  };
  /** The item with its bytes on the device; an evicted iCloud file is downloaded first. */
  const localItem = async (path: string) => {
    const item = await folder.info(uri(path));
    if (!item || item.local) return item;
    const state = await folder.ensureLocal(uri(path), LOCAL_WAIT_MS);
    if (state !== "local") throw new Error(`File not on the device (${state})`);
    return folder.info(uri(path));
  };

  return {
    uri,
    setDocumentsRoot(root, iCloudUri) {
      active = root;
      iCloud = iCloudUri;
    },
    async ensureLocal(path, timeoutMs = LOCAL_WAIT_MS) {
      return folder.ensureLocal(uri(path), timeoutMs);
    },
    async list(path) {
      return folder.list(uri(path));
    },
    async addFile(fromUri, to) {
      if (!isStudentPath(to)) throw new Error("addFile outside the student's folder");
      // The check for a file there (an evicted iCloud file's placeholder too) and the move are one step in the module.
      await folder.placeNew(fromUri, uri(to));
    },
    async exists(path) {
      return isStudentPath(path) ? (await folder.info(uri(path))) !== null : Paths.info(uri(path)).exists;
    },
    async mkdir(path) {
      if (isStudentPath(path)) await folder.makeDirectory(uri(path));
      else new Directory(uri(path)).create({ intermediates: true, idempotent: true });
    },
    async move(from, to) {
      if (!isStudentPath(from) && !isStudentPath(to)) {
        ensureParent(to);
        await new File(uri(from)).move(new File(uri(to)), { overwrite: true });
        return;
      }
      if (isStudentPath(from)) await localItem(from);
      await folder.place(uri(from), uri(to));
      // A download, not a move inside the folder: those keep the flag, and the student's own files stay in the backup.
      if (!isStudentPath(from) && onDevice(to)) await options.excludeFromBackup?.([uri(to)]);
    },
    async adopt(path) {
      if (isStudentPath(path) && onDevice(path)) await options.excludeFromBackup?.([uri(path)]);
    },
    async remove(path) {
      if (isStudentPath(path)) {
        await folder.remove(uri(path));
        return;
      }
      const file = new File(uri(path));
      if (file.exists) file.delete();
    },
    async size(path) {
      if (!isStudentPath(path)) {
        const file = new File(uri(path));
        return file.exists ? file.size : null;
      }
      return (await localItem(path))?.size ?? null;
    },
    async modifiedAt(path) {
      if (!isStudentPath(path)) {
        const file = new File(uri(path));
        return file.exists ? (file.modificationTime ?? null) : null;
      }
      return (await localItem(path))?.modifiedAt ?? null;
    },
    async hashFile(path) {
      if (!isStudentPath(path)) return (await new File(uri(path)).digest("SHA-256")).toLowerCase();
      await localItem(path);
      return folder.sha256(uri(path));
    },
    async stat(path) {
      if (!isStudentPath(path)) {
        const file = new File(uri(path));
        return file.exists ? { size: file.size, modifiedAt: file.modificationTime ?? null } : null;
      }
      const item = await folder.info(uri(path));
      return item && !item.directory ? { size: item.size ?? null, modifiedAt: item.modifiedAt ?? null } : null;
    },
    async readBytes(path) {
      if (isStudentPath(path)) await localItem(path);
      return new File(uri(path)).bytes();
    },
    async writeBytes(path, bytes) {
      if (isStudentPath(path)) throw new Error("writeBytes outside tmp/");
      ensureParent(path);
      const file = new File(uri(path));
      file.create({ overwrite: true });
      await file.write(bytes);
    },
    async openWriter(path) {
      if (isStudentPath(path)) throw new Error("openWriter outside tmp/");
      ensureParent(path);
      const file = new File(uri(path));
      file.create({ overwrite: true });
      // One open handle for the whole download, not an open, seek and close per chunk; after close a late chunk throws.
      const handle = file.open(FileMode.WriteOnly);
      return {
        write: (bytes) => handle.writeBytes(bytes),
        close: async () => handle.close(),
      };
    },
    async removeEmptyDirectory(path) {
      if (isStudentPath(path)) {
        await folder.removeEmptyDirectory(uri(path));
        return;
      }
      const directory = new Directory(uri(path));
      if (directory.exists && directory.list().length === 0) directory.delete();
    },
    async removeTree(path) {
      if (!path.startsWith("tmp/")) throw new Error("removeTree outside tmp/");
      const directory = new Directory(uri(path));
      if (directory.exists) directory.delete();
    },
  };
}
