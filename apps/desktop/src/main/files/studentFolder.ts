/**
 * The student's folder put together for the main process: where it is and how it moves (`home.ts`), the files in it with each call in its
 * turn (`turns.ts`), and Windows' dialog for another one.
 */
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import type { OpenDialogOptions } from "electron";
import type { DesktopFolder, DesktopFolderPick, DesktopFolderState } from "@studium-autopilot/bridge";
import type { Profile } from "../profile";
import { DISK_IO, createMainFiles, type MainFiles } from "./documents";
import { COPY_IO } from "./folderCopy";
import { createHome } from "./home";
import { removeStaleStaging } from "./staging";
import { createTurns, inTurn } from "./turns";

export interface StudentFolder extends Pick<DesktopFolder, "state" | "pick"> {
  path(): string;
  files: MainFiles;
  /** Goes on with a move the last run didn't finish. */
  resume(): Promise<void>;
}

export function openStudentFolder(deps: {
  profile: Profile;
  /** The app's own program folder. */
  program: string;
  readPdf(full: string): Promise<string[] | null>;
  showDialog(options: OpenDialogOptions): Promise<{ filePaths: string[] }>;
  changed(state: DesktopFolderState): void;
}): StudentFolder {
  const { documents, tmp, attachments, userData, data } = deps.profile;
  const turns = createTurns();
  // The code alone: the message names the file.
  const onError = (error: unknown) =>
    console.error("Studium Autopilot: the documents could not be moved:", (error as { code?: unknown } | null)?.code);
  const home = createHome({
    file: join(data, "folder.json"),
    fallback: documents,
    own: [userData, attachments, deps.program],
    io: COPY_IO,
    turns,
    changed: deps.changed,
    onError,
  });
  // Only the folder in Windows' Documents: one the student picked that is gone is said, never made again empty.
  if (!home.state().chosen) mkdirSync(documents, { recursive: true });
  // A copy across drives that a crash cut short; only files older than this start, so no move of this run is touched.
  void removeStaleStaging(home.folder(), Date.now());
  const roots = {
    get documents() {
      return home.folder();
    },
    tmp,
    attachments,
  };
  let picking: Promise<DesktopFolderPick> | null = null;
  const pick = async (): Promise<DesktopFolderPick> => {
    const { filePaths } = await deps.showDialog({
      title: "Ordner für deine Unterlagen wählen",
      buttonLabel: "Hierhin verschieben",
      defaultPath: dirname(home.folder()),
      properties: ["openDirectory", "promptToCreate"],
    });
    return filePaths[0] ? home.moveInto(filePaths[0]) : "cancelled";
  };
  return {
    path: home.folder,
    files: inTurn(createMainFiles(roots, DISK_IO, deps.readPdf), turns),
    resume: () => home.resume().catch(onError),
    state: async () => home.state(),
    // A second click before the dialog shows gets the first one's answer: never two dialogs, never two moves.
    pick: () => (picking ??= pick().finally(() => (picking = null))),
  };
}
