/**
 * The student's own files in a module's folder: whatever is in it that the sync didn't bring from ILIAS. A mail attachment, a scan
 * or an old exam from the Fachschaft, added on the module page or in the Files app, and a download the student edited once its
 * new version went next to it. They are real files in the student's folder like every download, and the sync never replaces,
 * moves or deletes them: it only ever writes, moves and deletes its own rows' files (studentFiles.test.ts).
 */
import { catalogModule, type ModuleCode, type ProgrammeCatalog } from "@studium-autopilot/core";
import { safeFileName } from "../ilias/fileName";
import { DOCUMENTS_DIR, joinPath, type FileSystem } from "./fileSystem";
import { extensionOf, moduleFolderName, nameKey } from "./names";
import { freeName } from "./relocate";
import type { DocumentStore } from "./store";
import { containerPath, documentPath, holdsName, loadTree, rootPath, takenNames, type DocumentTree } from "./tree";

export interface OwnFilesDeps {
  store: DocumentStore;
  fs: FileSystem;
  catalog: ProgrammeCatalog;
}

export interface OwnFile {
  /** `Documents/<module folder>/…/<name>`. */
  path: string;
  name: string;
  /** The folders between the module's folder and the file ("Altklausuren", "Übungen/Lösungen"); "" directly in it. */
  folder: string;
  /**
   * The same folders by the names the app shows: ILIAS's title where the sync made the folder for one of ILIAS's ("Codes/Skripte"
   * for the folder "Codes-Skripte" on disk), the name on disk where the student made it; [] directly in the module's folder.
   */
  folderTitles: string[];
}

/** Student folders deeper than this aren't walked: no student nests that far, and a link loop ends. */
const MAX_DEPTH = 12;

/** The module's folder: where the layout put its courses, else where it will (`<Code> <catalog title>`). */
function moduleFolder(tree: DocumentTree, catalog: ProgrammeCatalog, code: ModuleCode): string {
  const placed = [...tree.courses.values()].find((course) => course.moduleCode === code && course.topFolder !== "");
  return placed?.topFolder ?? moduleFolderName(code, catalogModule(catalog, code)?.title ?? "");
}

/**
 * ILIAS's title of each folder below the module's folder the sync made, by its path's name key: a course's folder in a module of
 * several courses, and every folder of a course. A folder that left ILIAS keeps its title unless a live one has its name now.
 */
function iliasFolderTitles(tree: DocumentTree, top: string): Map<string, string> {
  const titles = new Map<string, string>();
  const name = (path: string | null, title: string, live: boolean) => {
    if (!path?.startsWith(`${top}/`) || title === "") return;
    if (live || !titles.has(nameKey(path))) titles.set(nameKey(path), title);
  };
  for (const course of tree.courses.values())
    if (course.subfolder !== "") name(rootPath(course), course.title, course.removedAt === null);
  for (const row of tree.containers.values())
    if (row.parentId !== null) name(containerPath(tree, row.id), row.title, row.removedAt === null);
  return titles;
}

/** The files in the module's folder and every folder below it that no ILIAS row holds, in the order the folders list them. */
export async function ownFiles(deps: OwnFilesDeps, code: ModuleCode): Promise<OwnFile[]> {
  const tree = await loadTree(deps.store);
  const top = joinPath(DOCUMENTS_DIR, moduleFolder(tree, deps.catalog, code));
  const titles = iliasFolderTitles(tree, top);
  // Every name a row holds, on disk or not yet: a file at such a path is, or is about to be, the sync's.
  const ilias = new Set<string>();
  for (const row of tree.documents.values()) {
    const path = holdsName(row) ? documentPath(tree, row.id) : null;
    if (path?.startsWith(`${top}/`)) ilias.add(nameKey(path));
  }
  const found: OwnFile[] = [];
  const walk = async (dir: string, folder: string, folderTitles: string[], depth: number): Promise<void> => {
    for (const entry of (await deps.fs.list(dir)) ?? []) {
      const path = joinPath(dir, entry.name);
      if (!entry.directory) {
        if (!ilias.has(nameKey(path))) found.push({ path, name: entry.name, folder, folderTitles });
      } else if (depth < MAX_DEPTH) {
        await walk(
          path,
          joinPath(folder, entry.name),
          [...folderTitles, titles.get(nameKey(path)) ?? entry.name],
          depth + 1,
        );
      }
    }
  };
  await walk(top, "", [], 0);
  return found;
}

/**
 * Where a file the student adds to the module goes: directly into the module's folder under its own name, made safe for the disk.
 * It never replaces anything. A name that is taken there, on disk or by an ILIAS file not downloaded yet, gets " (2)", " (3)" …
 * before the extension, as the sync's own collisions do; the sync in turn puts an ILIAS file whose name the student's file has
 * next to it the same way.
 */
export async function ownFilePath(deps: OwnFilesDeps, code: ModuleCode, name: string): Promise<string> {
  const tree = await loadTree(deps.store);
  const top = moduleFolder(tree, deps.catalog, code);
  const extension = extensionOf(name);
  const base = extension ? name.slice(0, name.length - extension.length - 1) : name;
  const reserved = new Set<string>();
  for (const course of tree.courses.values()) {
    if (nameKey(course.topFolder) !== nameKey(top)) continue;
    if (course.subfolder !== "") reserved.add(nameKey(course.subfolder));
    else for (const key of takenNames(tree, course.refId)) reserved.add(key);
  }
  const dir = joinPath(DOCUMENTS_DIR, top);
  // What is on disk, compared as APFS does: "folien.pdf" is taken by "Folien.pdf".
  for (const entry of (await deps.fs.list(dir)) ?? []) reserved.add(nameKey(entry.name));
  return joinPath(dir, await freeName(deps.fs, dir, safeFileName(base, extension, code), reserved));
}
