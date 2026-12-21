import { catalogModule, type ModuleCode, type ProgrammeCatalog } from "@studium-autopilot/core";
import type { AddedFiles, OwnFileRow } from "../../state/documents";
import { count, plural } from "../../ui/text";
import { moduleLabel } from "../model/moduleNames";

/**
 * The module whose own files a page lists (`/unterlagen/eigene/<code>`), named as its other pages name it ("S110
 * Datenanalyse"); `unknown` for a code the catalog doesn't have, reachable only by a link, where "Datei hinzufügen" made a
 * folder for a module that doesn't exist. Such a page says what the module page and Modulinfo say and offers nothing to add.
 */
export function ownFilesModule(
  catalog: ProgrammeCatalog,
  code: string | undefined,
): { kind: "module"; code: ModuleCode; label: string } | { kind: "unknown" } {
  if (!code || !catalogModule(catalog, code)) return { kind: "unknown" };
  return { kind: "module", code, label: moduleLabel(catalog, code) };
}

/** "Altklausur WS25.pdf" → title "Altklausur WS25", extension "pdf": the type stands in the meta line, as on ILIAS's rows. */
export function ownFileName(name: string): { title: string; extension: string } {
  const match = /^(.+?)\.([A-Za-z0-9]{1,10})$/.exec(name);
  return match ? { title: match[1] ?? name, extension: match[2] ?? "" } : { title: name, extension: "" };
}

/** The type alone ("PDF"): on the own files' page, where the group's label names the folder. */
export function ownFileType(name: string): string {
  return ownFileName(name).extension.toUpperCase();
}

/**
 * The own files by where they lie, for their page: the files directly in the module's folder first (no label), then one group
 * per folder below it in the order found, labelled with its path ("Altklausuren › 2024") in the names the module page and the
 * folder pages use: ILIAS's title of a folder the sync made ("Codes/Skripte/…", on disk "Codes-Skripte-…"; final review).
 */
export function ownFileGroups<T extends Pick<OwnFileRow, "folder" | "folderTitles">>(
  files: readonly T[],
): { folder: string; label: string | null; files: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const file of files) groups.set(file.folder, [...(groups.get(file.folder) ?? []), file]);
  return [...groups]
    .sort(([a], [b]) => (a === "" ? -1 : b === "" ? 1 : 0))
    .map(([folder, list]) => ({
      folder,
      label: folder ? (list[0]?.folderTitles ?? []).join(" › ") : null,
      files: list,
    }));
}

/** The toast after "Datei hinzufügen": the name a file got when it isn't the one picked, and what failed. */
export function addedText(result: AddedFiles): string {
  if (result.kind === "busy") return "Die Unterlagen ziehen gerade um. Versuch es gleich noch einmal.";
  const { added, failed } = result;
  const renamed = added.filter((file) => file.renamed).length;
  const [only] = added;
  const done =
    added.length === 1 && only
      ? only.renamed
        ? `Hinzugefügt als „${ownFileName(only.name).title}“.`
        : `„${ownFileName(only.name).title}“ hinzugefügt.`
      : added.length > 1
        ? `${count(added.length, "Datei", "Dateien")} hinzugefügt${renamed ? `, ${renamed} mit neuem Namen` : ""}.`
        : "";
  if (!failed) return done;
  if (!added.length) return `Die ${plural(failed, "Datei ließ", "Dateien ließen")} sich nicht hinzufügen.`;
  return `${done} ${plural(failed, "Eine ließ", `${failed} ließen`)} sich nicht hinzufügen.`;
}
