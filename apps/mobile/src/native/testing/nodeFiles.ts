/**
 * Test support, imported only by tests: `AppFileSystem` on Node's fs under a temporary root that stands for the app container.
 * `Documents` on the device is `<root>/Documents`, the folder in iCloud Drive whatever `setDocumentsRoot` names. An evicted
 * iCloud file is a placeholder `.<name>.icloud` holding the bytes (`evict`); it comes back while `cloud.reachable`, as iOS
 * downloads it again, and stays "pending" otherwise.
 */
import { createHash } from "node:crypto";
import { appendFile, mkdir, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { LocalState } from "../documentFiles";
import type { AppFileSystem, StorageRoot } from "../files";

export interface NodeCloud {
  reachable: boolean;
}

const placeholderOf = (full: string) => join(dirname(full), `.${basename(full)}.icloud`);
const placeholderTarget = (name: string) => (/^\..+\.icloud$/.test(name) ? name.slice(1, -".icloud".length) : null);

async function present(full: string): Promise<boolean> {
  try {
    await stat(full);
    return true;
  } catch {
    return false;
  }
}

/** Moves a file to its placeholder, as iOS does to save space. */
export async function evict(full: string): Promise<void> {
  await rename(full, placeholderOf(full));
}

export function createNodeFiles(root: string, cloud: NodeCloud = { reachable: true }): AppFileSystem {
  let active: StorageRoot = "device";
  let iCloud: string | null = null;
  const full = (path: string) => {
    const [top = "", ...rest] = path.split("/");
    const base =
      top === "Device" || (top === "Documents" && active === "device")
        ? join(root, "Documents")
        : top === "iCloud" || top === "Documents"
          ? iCloud
          : join(root, top);
    if (base === null) throw new Error("iCloud Drive is off");
    return join(base, ...rest);
  };
  const ensureLocal = async (path: string): Promise<LocalState> => {
    if (await present(full(path))) return "local";
    if (!(await present(placeholderOf(full(path))))) return "missing";
    if (!cloud.reachable) return "pending";
    await rename(placeholderOf(full(path)), full(path));
    return "local";
  };
  /** The real file, downloaded first when evicted. */
  const local = async (path: string): Promise<string | null> => {
    const state = await ensureLocal(path);
    if (state === "missing") return null;
    if (state !== "local") throw new Error(`File not on the device (${state})`);
    return full(path);
  };
  return {
    uri: (path) => pathToFileURL(full(path)).href,
    setDocumentsRoot(next, iCloudUri) {
      active = next;
      iCloud = iCloudUri === null ? null : fileURLToPath(iCloudUri);
    },
    ensureLocal: (path) => ensureLocal(path),
    async list(path) {
      const names = await readdir(full(path)).catch(() => null);
      if (!names) return null;
      const entries = new Map<string, boolean>();
      for (const name of names.sort()) {
        const target = placeholderTarget(name);
        if (target === null && name.startsWith(".")) continue;
        const directory = target === null && (await stat(join(full(path), name))).isDirectory();
        if (!entries.has(target ?? name)) entries.set(target ?? name, directory);
      }
      return [...entries].map(([name, directory]) => ({ name, directory }));
    },
    async exists(path) {
      return (await present(full(path))) || (await present(placeholderOf(full(path))));
    },
    async addFile(fromUri, to) {
      if (to === "tmp" || to.startsWith("tmp/")) throw new Error("addFile outside the student's folder");
      if ((await present(full(to))) || (await present(placeholderOf(full(to)))))
        throw new Error("addFile: the name is taken");
      await mkdir(dirname(full(to)), { recursive: true });
      await rename(fileURLToPath(fromUri), full(to));
    },
    async mkdir(path) {
      await mkdir(full(path), { recursive: true });
    },
    async move(from, to) {
      const source = (await local(from)) ?? full(from);
      await mkdir(dirname(full(to)), { recursive: true });
      await rm(placeholderOf(full(to)), { force: true });
      await rename(source, full(to));
    },
    // Node's files have no backup flag or mark: a download's move gives a file nothing to give a kept one.
    adopt: async () => undefined,
    async remove(path) {
      await rm(full(path), { force: true });
      await rm(placeholderOf(full(path)), { force: true });
    },
    async size(path) {
      const file = await local(path);
      return file === null ? null : (await stat(file)).size;
    },
    async modifiedAt(path) {
      const file = await local(path);
      return file === null ? null : Math.floor((await stat(file)).mtimeMs);
    },
    async hashFile(path) {
      const file = (await local(path)) ?? full(path);
      return createHash("sha256")
        .update(await readFile(file))
        .digest("hex");
    },
    async stat(path) {
      if (await present(full(path))) {
        const info = await stat(full(path));
        return info.isFile() ? { size: info.size, modifiedAt: Math.floor(info.mtimeMs) } : null;
      }
      return (await present(placeholderOf(full(path)))) ? { size: null, modifiedAt: null } : null;
    },
    async readBytes(path) {
      return new Uint8Array(await readFile((await local(path)) ?? full(path)));
    },
    async writeBytes(path, bytes) {
      await mkdir(dirname(full(path)), { recursive: true });
      await writeFile(full(path), bytes);
    },
    async openWriter(path) {
      await mkdir(dirname(full(path)), { recursive: true });
      await writeFile(full(path), new Uint8Array());
      return { write: (bytes) => appendFile(full(path), bytes), close: async () => undefined };
    },
    async removeEmptyDirectory(path) {
      const entries = await readdir(full(path)).catch(() => null);
      if (entries?.length === 0) await rm(full(path), { recursive: true });
    },
    async removeTree(path) {
      if (!path.startsWith("tmp/")) throw new Error("removeTree outside tmp/");
      await rm(full(path), { recursive: true, force: true });
    },
  };
}
