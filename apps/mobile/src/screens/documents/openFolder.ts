import { router } from "expo-router";
import type { FolderRow } from "../../state/documents";

/** A module's folder is its module page; every other folder is the folder screen. */
export const openFolder = (folder: FolderRow) =>
  folder.id.startsWith("module:") && folder.moduleCode
    ? router.push({ pathname: "/studium/[code]", params: { code: folder.moduleCode } })
    : router.push({ pathname: "/unterlagen/[folderId]", params: { folderId: folder.id } });
