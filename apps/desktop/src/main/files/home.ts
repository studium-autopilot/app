/**
 * Where the student's documents are: `Documents\Studium Autopilot` until the student picks another place in Windows' folder dialog. Then
 * everything moves (`folderCopy.ts`), and a file in the app data (`folder.json`) says which folder counts at any moment: the old one until
 * the whole copy is checked, from then on the new one. A move that was cut off goes on at the next start.
 *
 * A picked folder that is gone (a drive unplugged, the folder renamed or deleted) is "lost" and never made again by the app: an empty folder in
 * its place would look as if the student had deleted every document. So is one the app can't know because `folder.json` can't be read.
 */
import { mkdirSync, readFileSync, statSync } from "node:fs";
import { mkdir, open, realpath, rename, rmdir, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative } from "node:path";
import type { DesktopFolderPick, DesktopFolderState } from "@studium-autopilot/bridge";
import { escapes } from "./confine";
import { InCloud, NoRoom, clearTree, copyTree, isSameFolder, type CopyIo } from "./folderCopy";
import { removeStaleStaging } from "./staging";
import type { Turns } from "./turns";

interface Saved {
  /** Null: the folder in Windows' Documents. */
  folder: string | null;
  /** How often the student picked: the same path picked again may be another drive. */
  picks: number;
  move: { from: string; to: string } | null;
  /** `folder.json` is there and can't be read, so the folder isn't known. Never written. */
  unknown?: true;
}

export interface Home {
  folder(): string;
  state(): DesktopFolderState;
  /** Goes on with a move the last run didn't finish. */
  resume(): Promise<void>;
  /** The folder the student picked in the dialog: the documents go into it, or into "Studium Autopilot" in it. */
  moveInto(picked: string): Promise<Exclude<DesktopFolderPick, "cancelled">>;
}

export interface HomeDeps {
  /** `folder.json` in the app data. */
  file: string;
  /** The folder in Windows' Documents, made when nothing else was picked. */
  fallback: string;
  /** Folders no document may go to: the app's own data, and its program, which an update replaces. */
  own: readonly string[];
  io: CopyIo;
  turns: Turns;
  changed(state: DesktopFolderState): void;
  onError(error: unknown): void;
}

const isString = (value: unknown): value is string => typeof value === "string" && value !== "";

function readSaved(file: string): Saved {
  try {
    const { folder, picks, move } = JSON.parse(readFileSync(file, "utf8")) as Partial<Saved>;
    return {
      folder: isString(folder) ? folder : null,
      picks: typeof picks === "number" ? picks : 0,
      move: move && isString(move.from) && isString(move.to) ? { from: move.from, to: move.to } : null,
    };
  } catch (error) {
    if ((error as NodeJS.ErrnoException | null)?.code === "ENOENT") return { folder: null, picks: 0, move: null };
    // Past every count so far, so the files are checked before a missing one counts as deleted.
    return { folder: null, picks: Date.now(), move: null, unknown: true };
  }
}

function isFolder(path: string): boolean {
  try {
    return statSync(path, { throwIfNoEntry: false })?.isDirectory() ?? false;
  } catch {
    // A drive that answers with an error is as good as gone.
    return false;
  }
}

/** The path with links resolved, also of a folder that isn't there yet. */
const real = (path: string): Promise<string> =>
  realpath(path).catch(async () => join(await realpath(dirname(path)), basename(path)));

/** True when `child` is `parent` or in it; both resolved, and Windows' names ignore case. */
const inside = (parent: string, child: string): boolean => !escapes(relative(parent, child));

export function createHome(deps: HomeDeps): Home {
  let saved = readSaved(deps.file);
  let running = false;
  // A pick and the rest of an old move one after the other: each starts from what the one before left.
  let last: Promise<unknown> = Promise.resolve();
  const oneByOne = <T>(run: () => Promise<T>): Promise<T> => {
    const next = last.then(run);
    last = next.catch(() => undefined);
    return next;
  };
  const folder = () => saved.folder ?? deps.fallback;
  const isReady = () => {
    // Perhaps another program only held it for a moment.
    if (saved.unknown) saved = readSaved(deps.file);
    return !saved.unknown && isFolder(folder());
  };
  if (!saved.unknown && saved.folder === null) mkdirSync(deps.fallback, { recursive: true });

  const state = (): DesktopFolderState => {
    const ready = isReady();
    return {
      folder: folder(),
      chosen: saved.folder !== null,
      picks: saved.picks,
      status: !ready ? "lost" : running ? "moving" : "ready",
    };
  };
  const save = async (next: Saved): Promise<void> => {
    await writeFile(`${deps.file}.new`, JSON.stringify(next), { encoding: "utf8", flush: true });
    await rename(`${deps.file}.new`, deps.file);
    saved = next;
    // Written through under its name too, before a file is deleted because of it.
    const handle = await open(deps.file, "r+");
    await handle.sync().finally(() => handle.close());
  };
  const stored = (path: string) => (path === deps.fallback ? null : path);

  const finish = ({ from, to }: { from: string; to: string }): Promise<"picked" | "full" | "cloud" | "failed"> =>
    deps.turns.move(async (flip) => {
      running = true;
      deps.changed(state());
      try {
        if (folder() !== to) {
          try {
            if (await isSameFolder(from, to)) throw new Error("a folder can't move into itself");
            await copyTree(deps.io, from, to);
          } catch (error) {
            await save({ ...saved, move: null });
            if (error instanceof NoRoom) return "full";
            if (error instanceof InCloud) return "cloud";
            deps.onError(error);
            return "failed";
          }
          await flip(() => save({ ...saved, folder: stored(to) }));
          deps.changed(state());
        }
        try {
          // The new folder may be on a drive that went meanwhile: nothing old is deleted then.
          if (isReady() && !(await isSameFolder(from, to)) && (await clearTree(deps.io, from, to)))
            await save({ ...saved, move: null });
        } catch (error) {
          // The documents are in the new folder already; the next start clears the old one.
          deps.onError(error);
        }
        return "picked";
      } finally {
        running = false;
        deps.changed(state());
      }
    });

  async function moveInto(picked: string): Promise<Exclude<DesktopFolderPick, "cancelled">> {
    const name = basename(deps.fallback);
    const to = basename(picked).toLowerCase() === name.toLowerCase() ? picked : join(picked, name);
    const target = await real(to);
    const ready = isReady();
    const old = saved.move && isFolder(saved.move.from) ? saved.move.from : null;
    // What the last move left in the old folder comes along first, unless it is where the documents go now.
    if (ready && old !== null && folder() === saved.move?.to && relative(await real(old), target) !== "")
      await finish({ from: old, to: folder() });
    // The new folder gone before the old one was cleared: what is still in the old one.
    const from = ready ? folder() : old;
    const source = from === null ? null : await real(from);
    if (ready && source !== null && relative(source, target) === "") return "same";
    const own = await Promise.all(deps.own.map(real));
    if (own.some((path) => inside(path, target))) return "refused";
    const back = source !== null && relative(source, target) === "";
    if (source !== null && !back && (inside(source, target) || inside(target, source))) return "refused";
    const made = await mkdir(to, { recursive: true });
    const picks = saved.picks + 1;
    if (from === null || back) {
      // Also says whether the app can write there, before a document can't be saved.
      await isSameFolder(to, to);
      await save({ folder: stored(to), picks, move: null });
      deps.changed(state());
      return "picked";
    }
    const move = { from, to };
    await save({ ...saved, picks, move });
    const answer = await finish(move);
    if (answer !== "picked" && made) await rmdir(to).catch(() => undefined);
    return answer;
  }

  return {
    folder,
    state,
    resume: () =>
      oneByOne(async () => {
        if (!saved.move) return;
        // The file that was being copied then.
        await removeStaleStaging(saved.move.to, Date.now());
        await finish(saved.move);
      }),
    moveInto: (picked) =>
      oneByOne(() =>
        moveInto(picked).catch((error: unknown) => {
          deps.onError(error);
          return "failed" as const;
        }),
      ),
  };
}
