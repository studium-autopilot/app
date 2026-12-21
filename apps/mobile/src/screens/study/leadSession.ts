import type { FolderRow } from "../../state/documents";
import { sessionFolderAt } from "../documents/sessionCells";
import type { AgendaItem } from "./studyModel";

/**
 * The ILIAS session folder a class of "Als Nächstes" stands for, where the ILIAS calendar names that class: the folder at its
 * day and time (`sessionFolderAt`). Null for a date that isn't a class, a class ILIAS has no session for, or one no folder fits.
 */
export function sessionFolderOf(item: AgendaItem, folders: readonly FolderRow[]): FolderRow | null {
  return item.kind === "session" && item.ilias
    ? sessionFolderAt(folders, item.session.date, item.session.startMinute)
    : null;
}
