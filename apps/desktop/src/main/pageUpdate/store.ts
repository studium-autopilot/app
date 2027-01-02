/**
 * The fixes for the page on this PC, in the app-data folder: `files/<sha256>` for what the built-in page doesn't have,
 * `packages/<id>.json` with the signed manifest, written last, so a package that is there is whole, and `state.json`. Every start
 * checks the signature and every hash again and keeps the files in memory, so nothing on the disk is trusted or can be changed
 * while the page runs. Whatever goes wrong here ends at the built-in page: this code itself can only be repaired by the Store.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { exportFile } from "../protocol";
import { readManifest, type PageFile, type PageManifest, type SignedManifest, type Trust } from "./manifest";

/** A package that was loaded this often without the page being drawn is never loaded again. */
const MAX_TRIES = 2;
/** The newest, and the one before it for when the newest doesn't start. */
const KEPT_PACKAGES = 2;

interface State {
  runtime: string;
  /** When the newest package seen was made: an older one, though signed, is never taken again. */
  newest: number;
  /** Package id → loads since the page was last drawn. */
  tries: Record<string, number>;
}

export interface Page {
  id: string;
  createdAt: number;
  files: ReadonlyMap<string, Uint8Array>;
}

export type PageStore = ReturnType<typeof createPageStore>;

const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

/** `folder`: the store's own; `builtIn`: the web export in the package. */
export function createPageStore(folder: string, builtIn: string, trust: Trust) {
  const filesFolder = join(folder, "files");
  const packagesFolder = join(folder, "packages");
  const stateFile = join(folder, "state.json");

  // Another version of the app: its page is newer than every fix made for the last one.
  let state = readState(stateFile);
  if (state?.runtime !== trust.runtime) {
    rmSync(folder, { recursive: true, force: true });
    state = { runtime: trust.runtime, newest: 0, tries: {} };
  }
  const known = state;
  mkdirSync(filesFolder, { recursive: true });
  mkdirSync(packagesFolder, { recursive: true });

  // At once, not in turn with other writes: after a crash of the page there may be no later.
  const save = () => {
    writeFileSync(`${stateFile}.new`, JSON.stringify(known));
    renameSync(`${stateFile}.new`, stateFile);
  };
  const failedBefore = (id: string) => (known.tries[id] ?? 0) >= MAX_TRIES;

  /** The package's file from the built-in page or the store, or null if neither has it as the manifest says. */
  const read = async ({ path, sha256: hash }: PageFile): Promise<Uint8Array | null> => {
    const inside = exportFile(builtIn, `/${path.split("/").map(encodeURIComponent).join("/")}`);
    for (const file of [inside, join(filesFolder, hash)]) {
      const bytes = file === null ? null : await readFile(file).catch(() => null);
      if (bytes && sha256(bytes) === hash) return bytes;
    }
    return null;
  };

  /** The packages that are there, the newest first. */
  const packages = (): PageManifest[] =>
    readdirSync(packagesFolder)
      .flatMap((name) => {
        try {
          const signed = JSON.parse(readFileSync(join(packagesFolder, name), "utf8")) as SignedManifest;
          return readManifest(signed, trust) ?? [];
        } catch {
          return [];
        }
      })
      .sort((a, b) => b.createdAt - a.createdAt);

  return {
    /**
     * The page to show instead of the built-in one, or null. Counted as a try before it is returned; `drawn` takes that back.
     */
    async choose(): Promise<Page | null> {
      try {
        for (const { id, createdAt, files } of packages()) {
          if (failedBefore(id)) continue;
          const parts = await Promise.all(files.map(async (file) => [file.path, await read(file)] as const));
          const whole = parts.filter((entry): entry is readonly [string, Uint8Array] => entry[1] !== null);
          if (whole.length < files.length) continue;
          known.tries[id] = (known.tries[id] ?? 0) + 1;
          save();
          return { id, createdAt, files: new Map(whole) };
        }
      } catch {
        // A disk that can't be read, or not written: without the count a package that crashes would be loaded for ever.
      }
      return null;
    },

    /** The page of this package has shown something. */
    drawn(id: string): void {
      delete known.tries[id];
      save();
    },

    /** The page of this package crashed or didn't load before it showed anything: never again. */
    failed(id: string): void {
      known.tries[id] = MAX_TRIES;
      save();
    },

    /** What of a package has to be downloaded, or null if the package is not to be taken: older than one seen, or it failed here. */
    async missing(manifest: PageManifest): Promise<PageFile[] | null> {
      if (manifest.createdAt < known.newest || failedBefore(manifest.id)) return null;
      known.newest = manifest.createdAt;
      save();
      const there = await Promise.all(manifest.files.map(read));
      return manifest.files.filter((_file, index) => there[index] === null);
    },

    /** Keeps a downloaded file; false if it isn't the one the manifest names. */
    async keep({ sha256: hash, size }: PageFile, bytes: Uint8Array): Promise<boolean> {
      if (bytes.length !== size || sha256(bytes) !== hash) return false;
      const file = join(filesFolder, hash);
      await writeFile(`${file}.new`, bytes);
      await rename(`${file}.new`, file);
      return true;
    },

    /** All files are there: from the next window on this is the page; what no kept package needs goes. False if it was already. */
    complete(id: string, signed: SignedManifest): boolean {
      const file = join(packagesFolder, `${id}.json`);
      const text = JSON.stringify(signed);
      if (existsSync(file) && readFileSync(file, "utf8") === text) return false;
      writeFileSync(`${file}.new`, text);
      renameSync(`${file}.new`, file);
      const kept = packages().slice(0, KEPT_PACKAGES);
      const names = new Set(kept.map((manifest) => `${manifest.id}.json`));
      const hashes = new Set(kept.flatMap((manifest) => manifest.files.map((entry) => entry.sha256)));
      for (const name of readdirSync(packagesFolder)) if (!names.has(name)) rmSync(join(packagesFolder, name));
      for (const name of readdirSync(filesFolder)) if (!hashes.has(name)) rmSync(join(filesFolder, name));
      return true;
    },
  };
}

function readState(file: string): State | null {
  try {
    const { runtime, newest, tries } = JSON.parse(readFileSync(file, "utf8")) as Partial<State>;
    if (typeof runtime !== "string" || !Number.isFinite(newest) || typeof tries !== "object" || tries === null)
      return null;
    return { runtime, newest: newest as number, tries };
  } catch {
    return null;
  }
}
