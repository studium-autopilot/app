/**
 * Cache-side (`tmp/…`) file operations shared by iOS (`expoFiles.ts`) and Android (`expoFiles.android.ts`).
 */
import { Directory, File, FileMode, Paths } from "expo-file-system";

export const withSlash = (base: string) => (base.endsWith("/") ? base : `${base}/`);
export const encodeSegments = (path: string) => path.split("/").map(encodeURIComponent).join("/");

export function createTmpFiles(uri: (path: string) => string) {
  const ensureParent = (path: string) => {
    const parent = path.slice(0, Math.max(0, path.lastIndexOf("/")));
    if (parent) new Directory(uri(parent)).create({ intermediates: true, idempotent: true });
  };

  return {
    exists: (path: string) => Paths.info(uri(path)).exists,
    mkdir: (path: string) => {
      new Directory(uri(path)).create({ intermediates: true, idempotent: true });
    },
    async move(from: string, to: string) {
      ensureParent(to);
      await new File(uri(from)).move(new File(uri(to)), { overwrite: true });
    },
    remove(path: string) {
      const file = new File(uri(path));
      if (file.exists) file.delete();
    },
    size(path: string): number | null {
      const file = new File(uri(path));
      return file.exists ? file.size : null;
    },
    modifiedAt(path: string): number | null {
      const file = new File(uri(path));
      return file.exists ? (file.modificationTime ?? null) : null;
    },
    async hashFile(path: string): Promise<string> {
      return (await new File(uri(path)).digest("SHA-256")).toLowerCase();
    },
    stat(path: string): { size: number; modifiedAt: number | null } | null {
      const file = new File(uri(path));
      return file.exists ? { size: file.size, modifiedAt: file.modificationTime ?? null } : null;
    },
    readBytes: (path: string) => new File(uri(path)).bytes(),
    async writeBytes(path: string, bytes: Uint8Array) {
      ensureParent(path);
      const file = new File(uri(path));
      file.create({ overwrite: true });
      await file.write(bytes);
    },
    openWriter(path: string) {
      ensureParent(path);
      const file = new File(uri(path));
      file.create({ overwrite: true });
      // One open handle for the whole download, not an open, seek and close per chunk; after close a late chunk throws.
      const handle = file.open(FileMode.WriteOnly);
      return { write: (bytes: Uint8Array) => handle.writeBytes(bytes), close: async () => handle.close() };
    },
    removeEmptyDirectory(path: string) {
      const directory = new Directory(uri(path));
      if (directory.exists && directory.list().length === 0) directory.delete();
    },
    removeTree(path: string) {
      if (!path.startsWith("tmp/")) throw new Error("removeTree outside tmp/");
      const directory = new Directory(uri(path));
      if (directory.exists) directory.delete();
    },
  };
}
