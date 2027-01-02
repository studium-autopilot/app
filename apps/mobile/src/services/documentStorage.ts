/**
 * Where the student's documents live: the app's folder on the device ("Auf meinem iPad") or its folder in iCloud Drive, as chosen
 * at setup and in Einstellungen. The sync stays the same; only the folder `Documents/…` points at changes (`native/files.ts`).
 *
 * - **Switching** moves every file, the student's own and edited ones too, and downloads nothing from ILIAS again. A file that is
 *   at the target already with the same content merges; different content moves next to it as "<name> (2)". Files evicted from
 *   iCloud Drive download from iCloud first. Moves run in the foreground before a refresh, and the sync waits until one is done.
 * - **iCloud Drive off** (signed out, or off for the app): its files aren't reachable, so the device's folder takes over and what
 *   the sync had downloaded downloads again there, as after a restore. When iCloud Drive is back, the files move there.
 * - **iCloud storage full:** files stay in the folder on the device and are uploaded once there is room; the notice says so.
 * - **Another iCloud account:** its folder lacks the files the sync downloaded, which download again.
 */
import { recoverAfterLaunch, sameContent } from "@studium-autopilot/uni";
import type { DocumentStorage } from "../data/deviceRepo";
import type { AppFileSystem, StorageRoot } from "../native/files";
import { checkFiles, refreshDocumentsView } from "./documents";
import { stopMirrorPush } from "./mirror/push";
import { setDevice, type Runtime } from "./runtime";

/** How long a move waits for iCloud to list the folder, so a file another device put there merges instead of colliding. */
const LISTING_WAIT_MS = 30_000;

const PREFIX: Record<StorageRoot, string> = { device: "Device", icloud: "iCloud" };

async function saveStorage(rt: Runtime, patch: Partial<DocumentStorage>): Promise<void> {
  await setDevice(rt, "documentStorage", { ...rt.device.documentStorage, ...patch });
}

/**
 * At launch and after a reload, before anything touches the files: points `Documents/…` at the folder in use. What was loading at a
 * kill is put back first: a check of the files passes over it, and the next sync would take its missing file for one the student
 * deleted.
 */
export async function openStorage(rt: Runtime): Promise<void> {
  await recoverAfterLaunch(rt.docs.store, rt.deps.files, rt.deps.clock);
  const storage = rt.device.documentStorage;
  if (storage.active === "device") {
    rt.deps.files.setDocumentsRoot("device", null);
    return;
  }
  const cloud = (await rt.deps.iCloud?.folder()) ?? null;
  if (!cloud) {
    await takeOverOnDevice(rt);
    await saveStorage(rt, { problem: storage.chosen === "icloud" ? "icloud-off" : null });
  } else if (cloud.account !== storage.account) {
    await adoptAccount(rt, cloud);
  } else {
    rt.deps.files.setDocumentsRoot("icloud", cloud.uri);
  }
}

/** The setup step and Einstellungen; the files follow at the next `settleStorage`. */
export async function chooseStorage(rt: Runtime, root: StorageRoot): Promise<void> {
  await saveStorage(rt, { chosen: root });
}

/**
 * Brings the files to the chosen folder when they are elsewhere and iCloud Drive allows it, and updates the notice. One at a time,
 * each after the one running, so a call always sees the state from its own time, and in turn with the syncs: an opened folder may
 * be loading its files.
 */
export function settleStorage(rt: Runtime): Promise<void> {
  const run = (rt.docs.storageSettling ?? Promise.resolve()).then(() => rt.docs.syncs(() => settle(rt)));
  const queued: Promise<void> = run
    .catch(() => undefined)
    .finally(() => {
      if (rt.docs.storageSettling === queued) rt.docs.storageSettling = null;
    });
  rt.docs.storageSettling = queued;
  return run;
}

/** Whether the files are where the last `settle` left them: iCloud Drive can go, or its account change, while the app is open. */
export async function storageInPlace(rt: Runtime): Promise<boolean> {
  const { active, account, moving } = rt.device.documentStorage;
  if (moving || active === "device") return !moving;
  const cloud = (await rt.deps.iCloud?.folder()) ?? null;
  return cloud !== null && cloud.account === account;
}

async function settle(rt: Runtime): Promise<void> {
  const want = rt.device.documentStorage.chosen ?? "device";
  let storage = rt.device.documentStorage;
  if (want === "device" && storage.active === "device" && !storage.moving) {
    if (storage.problem !== null) await saveStorage(rt, { problem: null });
    return;
  }
  const cloud = (await rt.deps.iCloud?.folder()) ?? null;
  if (!cloud) {
    if (storage.active === "icloud" || storage.moving) await takeOverOnDevice(rt);
    await saveStorage(rt, { problem: want === "icloud" ? "icloud-off" : null });
    return;
  }
  if (storage.active === "icloud" && cloud.account !== storage.account) await adoptAccount(rt, cloud);
  storage = rt.device.documentStorage;
  // A move the student turned back before it was done (the choice changed again meanwhile): what had reached the other folder
  // comes back, or `moving` would stay set and hold up every later push and move.
  const from = storage.active !== want ? storage.active : storage.moving ? opposite(want) : null;
  if (from !== null) {
    // A move can take minutes (and downloads from iCloud): never in the background task's 25 seconds.
    if (!rt.deps.inForeground() || !(await moveFiles(rt, cloud, from, want))) return;
  }
  const full = want === "icloud" && (await rt.deps.iCloud?.uploadProblem(cloud.uri)) === "quota";
  await saveStorage(rt, { problem: full ? "icloud-full" : null });
}

/** iCloud Drive is unreachable: the device's folder takes over, and what the sync had downloaded downloads again there. */
async function takeOverOnDevice(rt: Runtime): Promise<void> {
  // A push reads by paths, and would take another folder's file for the one it listed.
  await stopMirrorPush(rt);
  rt.deps.files.setDocumentsRoot("device", null);
  await saveStorage(rt, { active: "device", moving: false, account: null });
  await checkFiles(rt);
  await refreshDocumentsView(rt);
}

/** Another account's folder (or one the database doesn't know yet): what isn't there downloads again. */
async function adoptAccount(rt: Runtime, cloud: { uri: string; account: string }): Promise<void> {
  await stopMirrorPush(rt);
  rt.deps.files.setDocumentsRoot("icloud", cloud.uri);
  await rt.deps.iCloud?.listed(LISTING_WAIT_MS);
  await checkFiles(rt);
  await saveStorage(rt, { account: cloud.account });
  await refreshDocumentsView(rt);
}

const opposite = (root: StorageRoot): StorageRoot => (root === "device" ? "icloud" : "device");

/**
 * Moves the folder's contents; false while evicted iCloud files are still downloading (the next foreground goes on). A move that
 * throws leaves `moving` set and `Documents/…` at the source, where nothing was lost: the next `settle` finishes it, either way.
 */
async function moveFiles(
  rt: Runtime,
  cloud: { uri: string; account: string },
  from: StorageRoot,
  to: StorageRoot,
): Promise<boolean> {
  const fs = rt.deps.files;
  // A push reads the files by their paths, the search index too: neither may walk the tree while it moves.
  await stopMirrorPush(rt);
  await rt.docs.indexing;
  // `Documents/…` stays at the folder in use (the source, or the target of a move turned back) until every file has moved, so the
  // view keeps working meanwhile.
  fs.setDocumentsRoot(rt.device.documentStorage.active, cloud.uri);
  await saveStorage(rt, { moving: true });
  rt.changed();
  await rt.deps.iCloud?.listed(LISTING_WAIT_MS);
  const walk: Walk = { pending: 0, waitMs: undefined, failed: (error) => rt.deps.onError?.(error, "storage") };
  await moveTree(fs, PREFIX[from], PREFIX[to], "", walk);
  if (walk.pending > 0) return false;
  fs.setDocumentsRoot(to, cloud.uri);
  await saveStorage(rt, { active: to, moving: false, account: to === "icloud" ? cloud.account : null });
  // A file iCloud couldn't hand over stays where it was (nothing is deleted), and the sync downloads it again here.
  const { onDisk } = await checkFiles(rt);
  if (to === "device") await rt.deps.excludeFromBackup?.(onDisk.map((path) => fs.uri(path)));
  await refreshDocumentsView(rt);
  return true;
}

interface Walk {
  /** Files still downloading from iCloud: the move isn't done. */
  pending: number;
  /** How long to wait for a download; after the first one that doesn't arrive, nothing waits (the rest move next time). */
  waitMs: number | undefined;
  failed(error: unknown): void;
}

/** Moves everything under `from/dir` to `to/dir`; hidden entries (".Trash") stay. */
async function moveTree(fs: AppFileSystem, from: string, to: string, dir: string, walk: Walk): Promise<void> {
  for (const entry of (await fs.list(join(from, dir))) ?? []) {
    const path = join(dir, entry.name);
    if (entry.directory) {
      await fs.mkdir(join(to, path));
      await moveTree(fs, from, to, path, walk);
      await fs.removeEmptyDirectory(join(from, path));
      continue;
    }
    const ready = await readiness(fs, join(from, path), join(to, path), walk);
    if (ready === "pending") walk.pending++;
    // A file that fails to move stays where it was: nothing is lost, and it doesn't hold up the others.
    else if (ready === "ready") await moveFile(fs, join(from, path), join(to, dir), entry.name).catch(walk.failed);
  }
}

/**
 * Both the file and whatever is at its target must be on the device to compare and move them. A file that vanished meanwhile or
 * that iCloud can't download ("failed") is skipped and stays where it is.
 */
async function readiness(
  fs: AppFileSystem,
  source: string,
  target: string,
  walk: Walk,
): Promise<"ready" | "pending" | "skip"> {
  const state = await fs.ensureLocal(source, walk.waitMs);
  const atTarget = state === "local" && (await fs.exists(target)) ? await fs.ensureLocal(target, walk.waitMs) : "local";
  if (state === "pending" || atTarget === "pending") {
    walk.waitMs = 0;
    return "pending";
  }
  return state === "local" ? "ready" : "skip";
}

/** Moves one file into `dir`: the same content there already merges, different content keeps both. */
async function moveFile(fs: AppFileSystem, source: string, dir: string, name: string): Promise<void> {
  let target = join(dir, name);
  if (await fs.exists(target)) {
    if (await sameContent(fs, source, target).catch(() => false)) {
      await fs.remove(source);
      return;
    }
    target = await numberedTarget(fs, dir, name);
  }
  await fs.move(source, target);
}

/** "Folien.pdf" → "Folien (2).pdf", the first that is free. */
async function numberedTarget(fs: AppFileSystem, dir: string, name: string): Promise<string> {
  const dot = name.lastIndexOf(".");
  const [base, extension] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
  for (let n = 2; n < 1000; n++) {
    const target = join(dir, `${base} (${n})${extension}`);
    if (!(await fs.exists(target))) return target;
  }
  throw new Error("no free name");
}

const join = (dir: string, name: string) => (dir ? `${dir}/${name}` : name);
