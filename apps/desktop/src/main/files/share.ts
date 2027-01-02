/** "Teilen": Windows' own share window with the chosen files, as the phones' share sheet (`src/reminders/Share.cs`). */
import { basename } from "node:path";
import type { BrowserWindow } from "electron";
import { WINDOWS_HELPER, runHelper } from "../helper";
import { filesIn, type OpenFolders, type Shell } from "./shellOpen";

export interface Sharer {
  /** Opens the share window and resolves when it is over; rejects where Windows has none. Null without the program that opens it. */
  show: ((what: { title: string; files: string[] }) => Promise<unknown>) | null;
  /** Shows a file in Explorer, where the student shares it by hand. */
  shell: Pick<Shell, "showItemInFolder">;
}

/** The student may take their time in the share window, and the program they pick with the files. */
const LIMIT_MS = 11 * 60_000;

/** The share window over `window`. */
export function shareWindow(window: BrowserWindow): Sharer["show"] {
  if (!WINDOWS_HELPER) return null;
  const run = runHelper(WINDOWS_HELPER, LIMIT_MS);
  return (what) =>
    run("share", JSON.stringify({ ...what, window: String(window.getNativeWindowHandle().readBigUInt64LE()) }));
}

/** Resolves to how many of the files were there to share. */
export async function shareDocuments(folders: OpenFolders, sharer: Sharer, uris: readonly string[]): Promise<number> {
  const files = await filesIn(folders, uris);
  const [first] = files;
  if (first === undefined) return 0;
  const title = files.length === 1 ? basename(first) : `${files.length} Dateien`;
  const shown = await sharer.show?.({ title, files }).then(
    () => true,
    () => false,
  );
  if (!shown) sharer.shell.showItemInFolder(first);
  return files.length;
}
