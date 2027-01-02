/** Folders and a home for the tests of the move: the student's documents, an app data folder and a stick. */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import type { DesktopFolderState } from "@studium-autopilot/bridge";
import { createMainFiles } from "./documents";
import { COPY_IO, type CopyIo } from "./folderCopy";
import { createHome } from "./home";
import { createTurns, inTurn } from "./turns";

export const WRITTEN = new Date("2026-11-02T08:00:00.123Z");
export const DOCUMENTS: Readonly<Record<string, string>> = {
  "B110 Marketing/Folien/01 Einführung.pdf": "first",
  "B110 Marketing/Folien/02 Preise.pdf": "second",
  "S100 Mathe/Blatt 1.pdf": "sheet",
  "Eigene Notizen.docx": "mine",
};

export function put(folder: string, files: Readonly<Record<string, string>>): void {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, name)), { recursive: true });
    writeFileSync(join(folder, name), text);
    utimesSync(join(folder, name), WRITTEN, WRITTEN);
  }
}

/** Every file under a folder with its text, staging files too. */
export const filesIn = (folder: string): Record<string, string> =>
  existsSync(folder)
    ? Object.fromEntries(
        readdirSync(folder, { recursive: true, withFileTypes: true })
          .filter((entry) => entry.isFile())
          .map((entry) => join(entry.parentPath, entry.name))
          .map((full) => [relative(folder, full).replaceAll("\\", "/"), readFileSync(full, "utf8")]),
      )
    : {};

export interface Places {
  base: string;
  /** The folder in Windows' Documents, with `DOCUMENTS` in it. */
  old: string;
  userData: string;
  usb: string;
  /** Where the documents go when `usb` is picked. */
  target: string;
  journal: string;
}

export function makePlaces(): Places {
  const base = mkdtempSync(join(tmpdir(), "sa-desktop-home-"));
  const [old, userData, usb] = [
    join(base, "Documents", "Studium Autopilot"),
    join(base, "userData"),
    join(base, "usb"),
  ];
  for (const folder of [old, join(userData, "tmp"), usb]) mkdirSync(folder, { recursive: true });
  put(old, DOCUMENTS);
  return { base, old, userData, usb, target: join(usb, "Studium Autopilot"), journal: join(userData, "folder.json") };
}

/** The app starting: each call is the next start with what the one before left. */
export function start({ base, old, userData }: Places, io: Partial<CopyIo> = {}) {
  const states: DesktopFolderState[] = [];
  const errors: unknown[] = [];
  const turns = createTurns();
  const home = createHome({
    file: join(userData, "folder.json"),
    fallback: old,
    own: [userData],
    io: { ...COPY_IO, ...io },
    turns,
    changed: (state) => void states.push(state),
    onError: (error) => void errors.push(error),
  });
  const roots = {
    get documents() {
      return home.folder();
    },
    tmp: join(userData, "tmp"),
    attachments: join(base, "attachments"),
  };
  return { home, states, errors, files: inTurn(createMainFiles(roots), turns) };
}
