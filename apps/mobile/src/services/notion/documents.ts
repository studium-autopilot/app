/**
 * ILIAS's files as Notion's rows (`notionFiles`), in the order and under the folders Unterlagen shows, and their content. Only
 * what ILIAS gave: the student's own files have no row. A file that waits for its download is left out until it is there; one
 * the app doesn't download by itself (a recording, a very large file) stands there as a link.
 */
import {
  documentsView,
  MIRROR_MAX_BYTES,
  mirrorCandidates,
  type DocumentView,
  type MirrorCandidate,
} from "@studium-autopilot/uni";
import type { IsoDate } from "@studium-autopilot/core";
import { sendAs, type FileRow } from "@studium-autopilot/notion";
import { fileLimit } from "../dataUse";
import type { Runtime } from "../runtime";
import { moduleLabels } from "./rows";

/** Enough of the hash to tell two versions of one file apart. */
const versionOf = (sha256: string) => sha256.slice(0, 16);

const waits = (view: DocumentView) =>
  view.status !== "new" && view.status !== "seen" && sendAs(view.name) !== null && (view.size ?? 0) <= MIRROR_MAX_BYTES;

function rowOf(
  view: DocumentView,
  candidate: MirrorCandidate | undefined,
  module: string,
  folders: readonly string[],
): FileRow {
  const changed = candidate?.changed ?? null;
  return {
    id: view.id,
    title: view.title,
    module,
    folder: folders.join(" › "),
    ...(view.iliasUrl !== null ? { link: view.iliasUrl } : {}),
    ...(changed !== null ? { changed: changed as IsoDate } : {}),
    ...(view.removed ? { hint: "Nicht mehr in ILIAS" } : {}),
    version: candidate ? versionOf(candidate.synced.sha256) : null,
    name: view.name,
    size: candidate?.synced.bytes ?? view.size ?? 0,
  };
}

export async function notionFiles(rt: Runtime): Promise<FileRow[]> {
  const labels = moduleLabels(rt.catalog);
  const candidates = new Map((await mirrorCandidates(rt.docs.store)).map((one) => [one.id, one]));
  const { modules, folders } = await documentsView(rt.docs.store);
  const rows = new Map<string, FileRow>();
  const visit = (node: string, module: string, path: readonly string[]): void => {
    for (const entry of folders.get(node) ?? []) {
      if (entry.kind === "folder") visit(entry.id, module, [...path, entry.title]);
      if (entry.kind !== "document" || rows.has(entry.id)) continue;
      const candidate = candidates.get(entry.id);
      if (candidate || !waits(entry)) rows.set(entry.id, rowOf(entry, candidate, module, path));
    }
  };
  for (const { key, moduleCode, name } of modules)
    visit(key, moduleCode === null ? name : labels.nameOf(moduleCode), []);
  return [...rows.values()];
}

/**
 * The file as it lies on the device; null while it can't be read (gone, or iCloud didn't hand it over), `wifi` while it is too much
 * for the student's mobile data, by the same limit as its download.
 */
export async function notionContent(rt: Runtime, id: string): Promise<Uint8Array | "wifi" | null> {
  const candidate = (await mirrorCandidates(rt.docs.store)).find((one) => one.id === id);
  if (!candidate) return null;
  if (candidate.synced.bytes > fileLimit(rt.deps.dataUse?.() ?? "free")) return "wifi";
  return rt.deps.files.readBytes(candidate.path).catch(() => null);
}
