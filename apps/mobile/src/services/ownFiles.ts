/**
 * The module page's "Eigene Dateien": what is in a module's folder that didn't come from ILIAS (`ownFiles`), and "Datei
 * hinzufügen", which puts files from the document picker there (a mail attachment saved to Files, a scan, an old exam from the
 * Fachschaft). They are the student's: real files in the folder the Files app shows, in the device's backup, never touched by the
 * sync. Not in the snapshot: the page asks when it shows, comes back to the foreground, or after adding.
 */
import type { ModuleCode } from "@studium-autopilot/core";
import { nameKey, ownFilePath, ownFiles } from "@studium-autopilot/uni";
import type { AddedFiles, OwnFileRow, PickedUpload } from "../state/documents";
import type { Runtime } from "./runtime";

const ownDeps = (rt: Runtime) => ({ store: rt.documentStore, fs: rt.deps.files, catalog: rt.catalog });

/** None while the files move between the device and iCloud Drive: the folder is half in one place, half in the other. */
export async function listOwnFiles(rt: Runtime, code: ModuleCode): Promise<OwnFileRow[]> {
  if (rt.device.documentStorage.moving) return [];
  const files = await ownFiles(ownDeps(rt), code);
  return files.map((file) => ({ ...file, uri: rt.deps.files.uri(file.path) }));
}

/** One file after the other; one that fails doesn't stop the rest, and its picker copy stays in Caches for iOS to clear. */
export async function addOwnFiles(rt: Runtime, code: ModuleCode, picked: readonly PickedUpload[]): Promise<AddedFiles> {
  if (rt.device.documentStorage.moving) return { kind: "busy" };
  const added: { name: string; renamed: boolean }[] = [];
  let failed = 0;
  for (const file of picked) {
    try {
      const path = await ownFilePath(ownDeps(rt), code, file.name);
      await rt.deps.files.addFile(file.uri, path);
      const name = path.slice(path.lastIndexOf("/") + 1);
      added.push({ name, renamed: nameKey(name) !== nameKey(file.name) });
    } catch (error) {
      failed++;
      rt.deps.onError?.(error, "own-files");
    }
  }
  return { kind: "done", added, failed };
}
