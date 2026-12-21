/**
 * Web harness only (`scripts/web-shot.mjs`): `AppFileSystem` in memory, so the demo's document sync runs in a desktop browser.
 * Paths map as in `testing/nodeFiles.ts`; there is no iCloud eviction, every file is local.
 */
import type { AppFileSystem, StorageRoot } from "./files";

interface Entry {
  bytes: Uint8Array;
  modifiedAt: number;
}

const concat = (chunks: readonly Uint8Array[]): Uint8Array => {
  const all = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
  let at = 0;
  for (const chunk of chunks) {
    all.set(chunk, at);
    at += chunk.length;
  }
  return all;
};

export function createWebFiles(sha256: (bytes: Uint8Array) => Promise<string>): AppFileSystem {
  let active: StorageRoot = "device";
  const files = new Map<string, Entry>();
  const dirs = new Set<string>([""]);

  const full = (path: string) => {
    const [top = "", ...rest] = path.split("/");
    const base =
      top === "Device" || (top === "Documents" && active === "device")
        ? "Device"
        : top === "Documents"
          ? "iCloud"
          : top;
    return [base, ...rest].filter(Boolean).join("/");
  };
  const addParents = (path: string) => {
    const parts = path.split("/");
    for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join("/"));
  };
  const write = (path: string, bytes: Uint8Array) => {
    addParents(path);
    files.set(path, { bytes, modifiedAt: Date.now() });
  };
  /** Direct children of a folder: name → is a directory. */
  const children = (path: string) => {
    const prefix = path ? `${path}/` : "";
    const names = new Map<string, boolean>();
    for (const file of files.keys()) {
      if (!file.startsWith(prefix)) continue;
      const [name = "", ...below] = file.slice(prefix.length).split("/");
      names.set(name, below.length > 0 || (names.get(name) ?? false));
    }
    for (const dir of dirs)
      if (dir !== path && dir.startsWith(prefix)) names.set(dir.slice(prefix.length).split("/")[0] ?? "", true);
    names.delete("");
    return names;
  };
  const under = (path: string, root: string) => path === root || path.startsWith(`${root}/`);

  return {
    uri: (path) => `memory:///${full(path)}`,
    setDocumentsRoot(next) {
      active = next;
    },
    ensureLocal: async (path) => (files.has(full(path)) ? "local" : "missing"),
    async list(path) {
      const folder = full(path);
      if (!dirs.has(folder)) return null;
      return [...children(folder)]
        .filter(([name]) => !name.startsWith("."))
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([name, directory]) => ({ name, directory }));
    },
    exists: async (path) => files.has(full(path)) || dirs.has(full(path)),
    // A file the browser's chooser gave (`pickFiles.web.ts#pickUploads`), at its `blob:` address: read into the student's
    // folder, as the device moves the picker's copy there; the address goes once the file is in.
    async addFile(fromUri, to) {
      if (!fromUri.startsWith("blob:")) throw new Error("addFile: only a picked file's blob: address");
      if (to === "tmp" || to.startsWith("tmp/")) throw new Error("addFile outside the student's folder");
      const path = full(to);
      if (files.has(path) || dirs.has(path)) throw new Error("addFile: the name is taken");
      const bytes = new Uint8Array(await (await fetch(fromUri)).arrayBuffer());
      write(path, bytes);
      URL.revokeObjectURL(fromUri);
    },
    async mkdir(path) {
      const folder = full(path);
      addParents(folder);
      dirs.add(folder);
    },
    async move(from, to) {
      const entry = files.get(full(from));
      if (!entry) throw new Error(`move: ${from} is missing`);
      files.delete(full(from));
      write(full(to), entry.bytes);
    },
    // The browser's memory keeps no backup flag or mark: a download's move gives a file nothing to give a kept one.
    adopt: async () => undefined,
    remove: async (path) => void files.delete(full(path)),
    size: async (path) => files.get(full(path))?.bytes.length ?? null,
    modifiedAt: async (path) => files.get(full(path))?.modifiedAt ?? null,
    hashFile: async (path) => sha256(files.get(full(path))?.bytes ?? new Uint8Array()),
    async stat(path) {
      const entry = files.get(full(path));
      return entry ? { size: entry.bytes.length, modifiedAt: entry.modifiedAt } : null;
    },
    async readBytes(path) {
      const entry = files.get(full(path));
      if (!entry) throw new Error(`readBytes: ${path} is missing`);
      return entry.bytes;
    },
    writeBytes: async (path, bytes) => write(full(path), bytes),
    async openWriter(path) {
      const file = full(path);
      const chunks: Uint8Array[] = [];
      write(file, new Uint8Array());
      return {
        write: async (bytes: Uint8Array) => {
          chunks.push(bytes);
          write(file, concat(chunks));
        },
        close: async () => undefined,
      };
    },
    async removeEmptyDirectory(path) {
      const folder = full(path);
      if (dirs.has(folder) && children(folder).size === 0) dirs.delete(folder);
    },
    async removeTree(path) {
      if (!path.startsWith("tmp/")) throw new Error("removeTree outside tmp/");
      const root = full(path);
      for (const file of [...files.keys()]) if (under(file, root)) files.delete(file);
      for (const dir of [...dirs]) if (under(dir, root)) dirs.delete(dir);
    },
  };
}
