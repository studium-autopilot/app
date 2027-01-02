/** "Teilen": Windows' own share window with the chosen files, as the phones' share sheet (`src/reminders/Share.cs`). */
import { spawn, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { copyFile, mkdir } from "node:fs/promises";
import { basename, join } from "node:path";
import type { BrowserWindow } from "electron";
import { WINDOWS_HELPER } from "../helper";
import { filesIn, type OpenFolders, type Shell } from "./shellOpen";

export interface Sharer {
  /** Opens the share window and resolves once it is there; rejects where Windows has none. Null without the program that opens it. */
  show: ((what: { title: string; files: string[] }) => Promise<unknown>) | null;
  /** A folder for copies of files whose path is too long for the share window; the app empties it at its next start. */
  copies: string;
  /** Shows a file in Explorer, where the student shares it by hand. */
  shell: Pick<Shell, "showItemInFolder">;
}

/** Windows' own API takes no longer path (`MAX_PATH`), and folders in folders with long names get there. */
const LONGEST_PATH = 259;

async function withinReach(file: string, copies: string): Promise<string> {
  if (file.length <= LONGEST_PATH) return file;
  const folder = join(copies, randomUUID());
  await mkdir(folder, { recursive: true });
  const copy = join(folder, basename(file));
  await copyFile(file, copy);
  return copy;
}

/**
 * The share window over `window`. The program that opens it says so and lives on for the one the student picks, which takes the files
 * from it. The next share ends it, but only once its own window is there: Windows opens none after the one before lost its program.
 */
export function shareWindow(window: () => BrowserWindow): Sharer["show"] {
  const program = WINDOWS_HELPER;
  if (!program) return null;
  let last: ChildProcess | null = null;
  return (what) =>
    new Promise<void>((resolve, reject) => {
      const child = spawn(program, ["share"], { stdio: ["pipe", "pipe", "ignore"] });
      child.stdout.once("data", () => {
        last?.kill();
        last = child;
        resolve();
      });
      child.once("error", reject);
      child.once("exit", () => reject(new Error("no share window")));
      // A program that ended early closes the pipe; its end is reported above.
      child.stdin.on("error", () => undefined);
      child.stdin.end(
        JSON.stringify({ ...what, window: String(window().getNativeWindowHandle().readBigUInt64LE()) }),
        "utf8",
      );
    });
}

/** Resolves to how many of the files were there to share. */
export async function shareDocuments(folders: OpenFolders, sharer: Sharer, uris: readonly string[]): Promise<number> {
  const files = await filesIn(folders, uris);
  const [first] = files;
  if (first === undefined) return 0;
  const title = files.length === 1 ? basename(first) : `${files.length} Dateien`;
  const { show } = sharer;
  const shown =
    show !== null &&
    (await Promise.all(files.map((file) => withinReach(file, sharer.copies)))
      .then((near) => show({ title, files: near }))
      .then(
        () => true,
        () => false,
      ));
  if (!shown) sharer.shell.showItemInFolder(first);
  return files.length;
}
