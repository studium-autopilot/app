/**
 * Moving files and folders after a rename or move in ILIAS. The disk moves first, the row follows. Until the row is written, the
 * sync state keeps it (`moving`): a run killed in between leaves the files where the rows don't expect them, and the next run's
 * missing-file check would take them for files the student deleted, so that run writes the row first (`finishMove`). Nothing is
 * overwritten: when a target exists already (a folder or file the student made), the contents move one by one and a file that
 * still collides gets a free name. The one deletion is a file whose target holds the very same bytes (another device sharing the
 * folder through iCloud Drive moved it first, or an earlier sign-in left it there): one copy is enough, and the one kept gets the
 * platform's step for a download (`adopt`) that the deleted one had.
 *
 * A rename that changes only letter case goes through a third name (APFS is case-insensitive). That name is a free one and is
 * kept in the pending move, so a run killed between the two hops finishes the second; on a case-sensitive file system, where
 * the new name can be another entry the student made, that entry is left alone and the move counts as `occupied`.
 */
import { joinPath, parentPath, type FileSystem } from "./fileSystem";
import { nameKey, uniqueName } from "./names";
import type { DocumentStore } from "./store";
import { sameContent } from "./syncedFile";
import {
  containerPath,
  containersIn,
  documentPath,
  documentsIn,
  hasFile,
  rootPath,
  saveCourse,
  patchDocument,
  setContainer,
  setDocument,
  takenNames,
  type DocumentTree,
} from "./tree";
import type { ContainerRow, DocumentRow, PendingMove } from "./types";

export interface RelocateDeps {
  fs: FileSystem;
  store: DocumentStore;
  tree: DocumentTree;
}

export type MoveResult = "moved" | "same" | "absent" | "occupied";

/** A name next to `path` that nothing has, for the middle hop of a case-only rename. */
async function freeStep(fs: FileSystem, path: string): Promise<string> {
  for (let attempt = 1; attempt <= 100; attempt++) {
    const step = `${path}.renaming${attempt > 1 ? `-${attempt}` : ""}`;
    if (!(await fs.exists(step))) return step;
  }
  throw new Error("moveEntry: no free name for the step");
}

/**
 * Moves whatever is at `from` to `to`, creating the parent; never onto something that exists. `onStep` learns the middle name
 * of a case-only rename before anything moves (to keep it in the pending move).
 */
export async function moveEntry(
  fs: FileSystem,
  from: string,
  to: string,
  onStep?: (step: string) => Promise<void>,
): Promise<MoveResult> {
  if (from === to) return "same";
  if (!(await fs.exists(from))) return "absent";
  const caseOnly = nameKey(from) === nameKey(to);
  if (!caseOnly && (await fs.exists(to))) return "occupied";
  await fs.mkdir(parentPath(to));
  if (!caseOnly) {
    await fs.move(from, to);
    return "moved";
  }
  const step = await freeStep(fs, from);
  await onStep?.(step);
  await fs.move(from, step);
  // Still there with `from` gone: a case-sensitive file system, and `to` is another entry. It stays; `from` goes back.
  if (await fs.exists(to)) {
    await fs.move(step, from);
    return "occupied";
  }
  await fs.move(step, to);
  return "moved";
}

/** A name in `dir` that neither a sibling row nor anything on disk has. */
export async function freeName(
  fs: FileSystem,
  dir: string,
  desired: string,
  taken: ReadonlySet<string>,
): Promise<string> {
  const blocked = new Set(taken);
  for (let attempt = 0; attempt < 100; attempt++) {
    const name = uniqueName(desired, blocked);
    if (!(await fs.exists(joinPath(dir, name)))) return name;
    blocked.add(nameKey(name));
  }
  throw new Error("freeName: no free name");
}

export async function setMoving(store: DocumentStore, moving: PendingMove | null): Promise<void> {
  await store.updateSyncState((state) => ({ ...state, moving }));
}

/**
 * A move the last run made on disk without writing its row: the row is written when the disk shows the move happened. Nothing is
 * written for a row that is gone by now, or a document that holds another version: the pending row would bring the old one back.
 */
export async function finishMove(deps: RelocateDeps): Promise<void> {
  const pending = (await deps.store.syncState()).moving;
  if (!pending) return;
  const done = async (to: string | null) => {
    if (to === null) return false;
    // Killed between the hops of a case-only rename: the second hop, or back where it was when `to` is another entry.
    if (pending.temp && (await deps.fs.exists(pending.temp)) && !(await deps.fs.exists(pending.from))) {
      await deps.fs.move(pending.temp, (await deps.fs.exists(to)) ? pending.from : to);
    }
    return !(await deps.fs.exists(pending.from)) && (await deps.fs.exists(to));
  };
  if (pending.kind === "root") {
    if (await done(rootPath(pending.row))) await saveCourse(deps.store, deps.tree, pending.row);
  } else if (pending.kind === "container") {
    const before = deps.tree.containers.get(pending.row.id);
    if (before) {
      setContainer(deps.tree, pending.row);
      if (await done(containerPath(deps.tree, pending.row.id))) await deps.store.putContainer(pending.row);
      else setContainer(deps.tree, before);
    }
  } else {
    const before = deps.tree.documents.get(pending.row.id);
    if (before && before.sha256 === pending.row.sha256) {
      // Only a file on the device is moved. One that also loaded then has ended with its run, unless the row says it still loads.
      const loads = before.file === "downloading";
      const downloadStartedAt = loads ? before.downloadStartedAt : null;
      const row: DocumentRow = { ...pending.row, file: loads ? "downloading" : "local", downloadStartedAt };
      setDocument(deps.tree, row);
      if (await done(documentPath(deps.tree, row.id))) await deps.store.putDocument(row);
      else setDocument(deps.tree, before);
    }
  }
  await setMoving(deps.store, null);
}

/** Moves the local files below `containerId` one by one from `fromDir` to `toDir` (which may exist already). */
export async function moveContents(
  deps: RelocateDeps,
  containerId: string,
  fromDir: string,
  toDir: string,
): Promise<void> {
  for (const child of containersIn(deps.tree, containerId)) {
    const from = joinPath(fromDir, child.name);
    const to = joinPath(toDir, child.name);
    if ((await moveEntry(deps.fs, from, to)) === "occupied") await moveContents(deps, child.id, from, to);
  }
  for (const document of documentsIn(deps.tree, containerId)) {
    if (!hasFile(document)) continue;
    const from = joinPath(fromDir, document.name);
    const to = joinPath(toDir, document.name);
    if ((await moveEntry(deps.fs, from, to)) !== "occupied") continue;
    if (await sameContent(deps.fs, from, to)) {
      await deps.fs.adopt(to);
      await deps.fs.remove(from);
      continue;
    }
    const name = await freeName(deps.fs, toDir, document.name, takenNames(deps.tree, containerId, document.id));
    await moveEntry(deps.fs, from, joinPath(toDir, name));
    await patchDocument(deps.store, deps.tree, document.id, { name });
  }
}

/**
 * Puts `after` in place of `before` (new name or parent) and moves the folder on disk. Returns false and restores the tree
 * when the file system failed; the next listing tries again.
 */
export async function relocateContainer(
  deps: RelocateDeps,
  before: ContainerRow,
  after: ContainerRow,
): Promise<boolean> {
  const from = containerPath(deps.tree, before.id);
  setContainer(deps.tree, after);
  const to = containerPath(deps.tree, after.id);
  const moves = from !== null && to !== null && from !== to;
  try {
    if (moves) {
      const pending: PendingMove = { kind: "container", row: after, from };
      await setMoving(deps.store, pending);
      const moved = await moveEntry(deps.fs, from, to, (temp) => setMoving(deps.store, { ...pending, temp }));
      if (moved === "occupied") await moveContents(deps, after.id, from, to);
    }
    await deps.store.putContainer(after);
    if (moves) await setMoving(deps.store, null);
    return true;
  } catch {
    setContainer(deps.tree, before);
    return false;
  }
}

/**
 * The row of a moved file couldn't be written: the file goes back to where its row says it is, before a running download puts
 * another one there. If that fails too, the move stays pending for `finishMove`.
 */
async function moveBack(deps: RelocateDeps, pending: PendingMove, at: string): Promise<void> {
  try {
    const onStep = (temp: string) => setMoving(deps.store, { ...pending, temp });
    if ((await moveEntry(deps.fs, at, pending.from, onStep)) === "moved") await setMoving(deps.store, null);
  } catch {
    // The next run finishes the move.
  }
}

/**
 * Same for a document: applies `patch` (new name, parent or title plus listing fields) and moves a local file. A file whose new
 * name is taken on disk gets a free one. Returns null and restores the tree when the file system failed.
 */
export async function relocateDocument(
  deps: RelocateDeps,
  id: string,
  patch: Partial<DocumentRow>,
): Promise<DocumentRow | null> {
  const before = deps.tree.documents.get(id);
  if (!before) return null;
  const from = documentPath(deps.tree, id);
  let name = patch.name ?? before.name;
  setDocument(deps.tree, { ...before, ...patch, name });
  let undo: (() => Promise<void>) | null = null;
  try {
    const to = documentPath(deps.tree, id);
    const moves = hasFile(before) && from !== null && to !== null && from !== to;
    if (moves) {
      const occupied = nameKey(from) !== nameKey(to) && (await deps.fs.exists(to));
      const duplicate = occupied && (await sameContent(deps.fs, from, to));
      if (occupied && !duplicate) {
        name = await freeName(
          deps.fs,
          parentPath(to),
          name,
          takenNames(deps.tree, patch.parentId ?? before.parentId, id),
        );
      }
      const pending = (): PendingMove => ({ kind: "document", row: { ...before, ...patch, name }, from });
      const onStep = (temp: string) => setMoving(deps.store, { ...pending(), temp });
      await setMoving(deps.store, pending());
      if (duplicate) await deps.fs.adopt(to);
      if (duplicate) await deps.fs.remove(from);
      else if ((await moveEntry(deps.fs, from, joinPath(parentPath(to), name), onStep)) === "occupied") {
        // A case-only rename onto another file of a case-sensitive file system: that file stays, this one takes a free name.
        name = await freeName(
          deps.fs,
          parentPath(to),
          name,
          takenNames(deps.tree, patch.parentId ?? before.parentId, id),
        );
        await setMoving(deps.store, pending());
        await moveEntry(deps.fs, from, joinPath(parentPath(to), name));
      }
      undo = () => moveBack(deps, pending(), joinPath(parentPath(to), name));
    }
    const row = await patchDocument(deps.store, deps.tree, id, { ...patch, name });
    // The row is written, so the move is done: a note of it that stays is one the next run finds finished.
    if (moves) await setMoving(deps.store, null).catch(() => undefined);
    return row;
  } catch {
    setDocument(deps.tree, before);
    await undo?.();
    return null;
  }
}

/**
 * What is left in a top folder once every course in it moved to another (the module's catalog title changed): the student's own
 * files and folders, which no row knows. They follow entry by entry; a name taken at the target gets a free one, nothing is
 * overwritten, and the old folder goes once empty.
 */
export async function moveLeftovers(fs: FileSystem, from: string, to: string): Promise<void> {
  for (const entry of (await fs.list(from)) ?? []) {
    const source = joinPath(from, entry.name);
    const target = joinPath(to, entry.name);
    if ((await moveEntry(fs, source, target)) !== "occupied") continue;
    if (entry.directory && (await fs.list(target)) !== null) await moveLeftovers(fs, source, target);
    else await moveEntry(fs, source, joinPath(to, await freeName(fs, to, entry.name, new Set())));
  }
  await fs.removeEmptyDirectory(from);
}

/**
 * Moves a course root from one folder to another; a move into its own subfolder (or out of it) goes entry by entry. `onStep` as
 * for `moveEntry`.
 */
export async function relocateRoot(
  deps: RelocateDeps,
  courseId: string,
  from: string,
  to: string,
  onStep?: (step: string) => Promise<void>,
): Promise<void> {
  if (from === to) return;
  const nested = to.startsWith(`${from}/`) || from.startsWith(`${to}/`);
  if (nested) {
    if (await deps.fs.exists(from)) await moveContents(deps, courseId, from, to);
    return;
  }
  if ((await moveEntry(deps.fs, from, to, onStep)) === "occupied") await moveContents(deps, courseId, from, to);
}
