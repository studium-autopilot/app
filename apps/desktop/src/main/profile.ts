/**
 * Where the Windows app keeps things: its data (databases, secrets, login state, downloads in flight) in Electron's app-data
 * folder, the student's documents in `Documents\Studium Autopilot`, where Explorer shows them, and the Postfach's opened
 * attachments in Windows' temporary folder. A throwaway profile (`--sa-profile=<folder>`, `launch.ts`) puts all three into that
 * folder instead (`userData\`, `Documents\Studium Autopilot\`, `Temp\`): for the smoke test and trying things out, so none
 * touches the real ones.
 */
import { join } from "node:path";

export interface Profile {
  /** Electron's own data and the app's (`data\`, `tmp\`). */
  userData: string;
  /** Databases, secrets, login state. */
  data: string;
  /** Downloads in flight (`tmp/…` paths). */
  tmp: string;
  /** The student's folder (`Documents/…` paths). */
  documents: string;
  /**
   * Opened mail attachments (`tmp/postfach/…` paths), which other programs open. Not in the app data: the Store package's app
   * data is redirected into the package (docs/desktop.md › Microsoft Store package), where Explorer and a program started outside
   * it find no file. Windows' temporary folder isn't redirected and, at its default place in the profile, belongs to the
   * signed-in user as the app data does; a `TMP` moved outside the profile loses that (docs/desktop.md › Mail).
   */
  attachments: string;
  /**
   * The folder the app runs in (`process.chdir`), where a file dialog with no folder of its own opens: Windows' Documents (the
   * throwaway profile's `Documents\`). A Store app starts in `C:\Windows\System32`, and the flashcard import's, "Datei
   * hinzufügen"'s and the Postfach's pickers opened there. The app and its Chromium processes keep it as their working folder
   * while they run, as any program started from a folder does.
   */
  workingFolder: string;
}

export const DOCUMENTS_FOLDER_NAME = "Studium Autopilot";
const TEMP_FOLDER_NAME = "Studium Autopilot";

export function profileOf(
  paths: { userData: string; documents: string; temp: string },
  profileFolder: string | null,
): Profile {
  const userData = profileFolder ? join(profileFolder, "userData") : paths.userData;
  const documentsRoot = profileFolder ? join(profileFolder, "Documents") : paths.documents;
  const tempRoot = profileFolder ? join(profileFolder, "Temp") : paths.temp;
  return {
    userData,
    data: join(userData, "data"),
    tmp: join(userData, "tmp"),
    documents: join(documentsRoot, DOCUMENTS_FOLDER_NAME),
    attachments: join(tempRoot, TEMP_FOLDER_NAME, "postfach"),
    workingFolder: documentsRoot,
  };
}
