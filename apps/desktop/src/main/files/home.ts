/**
 * Where the student's documents are: `Documents\Studium Autopilot` until the student picks another place in Windows' folder dialog. Then
 * everything moves (`folderCopy.ts`), and a file in the app data (`folder.json`) says which folder counts at any moment: the old one until
 * the whole copy is checked, from then on the new one. A move that was cut off goes on at the next start.
 *
 * A picked folder that is gone (a drive unplugged, the folder renamed or deleted) is "lost" and never made again by the app: an empty folder in
 * its place would look as if the student had deleted every document.
 */
import { readFileSync, statSync } from "node:fs";
import { mkdir, open, realpath, rename, rm, writeFile } from "node:fs/promises";
import { basename, join, relative } from "node:path";
import type { DesktopFolderPick, DesktopFolderState } from "@studium-autopilot/bridge";
import { escapes } from "./confine";
import { NoRoom, clearTree, copyTree, type CopyIo } from "./folderCopy";
import { removeStaleStaging, stagingName } from "./staging";
import type { Turns } from "./turns";

interface Saved {
  /** Null: the folder in Windows' Documents. */
  folder: string | null;
  /** How often the student picked: the same path picked again may be another drive. */
  picks: number;
  move: { from: string; to: string } | null;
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
  /** The folder in Windows' Documents. */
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
  } catch {
    // Nothing picked yet.
    return { folder: null, picks: 0, move: null };
  }
}

const isFolder = (path: string): boolean => statSync(path, { throwIfNoEntry: false })?.isDirectory() ?? false;

/** True when `child` is `parent` or in it; both resolved, and Windows' names ignore case. */
const inside = (parent: string, child: string): boolean => !escapes(relative(parent, child));

export function createHome(deps: HomeDeps): Home {
  let saved = readSaved(deps.file);
  let running = false;
  const folder = () => saved.folder ?? deps.fallback;
  const isReady = () => {
    try {
      return isFolder(folder());
    } catch {
      // A drive that answers with an error is as good as gone.
      return false;
    }
  };
  const state = (): DesktopFolderState => ({
    folder: folder(),
    chosen: saved.folder !== null,
    picks: saved.picks,
    status: !isReady() ? "lost" : running ? "moving" : "ready",
  });
  const save = async (next: Saved): Promise<void> => {
    await writeFile(`${deps.file}.new`, JSON.stringify(next), { encoding: "utf8", flush: true });
    await rename(`${deps.file}.new`, deps.file);
    saved = next;
  };
  const stored = (path: string) => (path === deps.fallback ? null : path);

  const finish = ({ from, to }: { from: string; to: string }): Promise<"picked" | "full" | "failed"> =>
    deps.turns.move(async (flip) => {
      running = true;
      deps.changed(state());
      try {
        if (folder() !== to) {
          try {
            await copyTree(deps.io, from, to);
          } catch (error) {
            await save({ ...saved, move: null });
            if (error instanceof NoRoom) return "full";
            deps.onError(error);
            return "failed";
          }
          await flip(() => save({ ...saved, folder: stored(to) }));
          deps.changed(state());
        }
        // The new folder may be on a drive that went meanwhile: nothing old is deleted then.
        if (isReady() && (await clearTree(deps.io, from, to))) await save({ ...saved, move: null });
        return "picked";
      } finally {
        running = false;
        deps.changed(state());
      }
    });

  return {
    folder,
    state,
    async resume() {
      if (!saved.move) return;
      // The file that was being copied then.
      await removeStaleStaging(saved.move.to, Date.now());
      await finish(saved.move);
    },
    async moveInto(picked) {
      if (running) return "failed";
      const name = basename(deps.fallback);
      const to = basename(picked).toLowerCase() === name.toLowerCase() ? picked : join(picked, name);
      try {
        const ready = isReady();
        const real = await realpath(to).catch(async () => join(await realpath(picked), relative(picked, to)));
        const now = ready ? await realpath(folder()) : null;
        if (now !== null && relative(now, real) === "") return "same";
        const own = await Promise.all(deps.own.map((path) => realpath(path)));
        if (own.some((path) => inside(path, real))) return "refused";
        if (now !== null && (inside(now, real) || inside(real, now))) return "refused";
        await mkdir(to, { recursive: true });
        // Said now, not by a document that can't be saved later.
        const probe = join(to, stagingName("umzug"));
        await (await open(probe, "wx")).close();
        await rm(probe, { force: true });
        const picks = saved.picks + 1;
        // What the last move left in the old folder comes along first. The folder gone before it was cleared: everything is still there.
        if (ready && saved.move) await finish(saved.move);
        const from = ready ? folder() : saved.move && isFolder(saved.move.from) ? saved.move.from : null;
        if (from !== null) {
          const move = { from, to };
          await save({ ...saved, picks, move });
          return await finish(move);
        }
        await save({ folder: stored(to), picks, move: null });
        deps.changed(state());
        return "picked";
      } catch (error) {
        deps.onError(error);
        return "failed";
      }
    },
  };
}
