/**
 * The mailbox's folders in the student's words: the three every mailbox has stand in the list's head, the rest (archive, their own,
 * spam, trash) behind the folder button. A server's name never shows as it is.
 */
import type { MailFilter, MailFolder, MailFolderInfo, MainFolder } from "@studium-autopilot/uni";

export const MAIN_FOLDERS: readonly MainFolder[] = ["inbox", "sent", "drafts"];

export const isMainFolder = (folder: MailFolder): folder is MainFolder =>
  (MAIN_FOLDERS as readonly MailFolder[]).includes(folder);

const LABEL: Readonly<Record<string, string>> = {
  inbox: "Eingang",
  sent: "Gesendet",
  drafts: "Entwürfe",
  archive: "Archiv",
  junk: "Spam",
  trash: "Papierkorb",
};

type Folders = readonly MailFolderInfo[] | null;

/** The university's server keeps every folder under "Mail", others under "INBOX": both say nothing to a student. */
const ROOTS = new Set(["mail", "inbox"]);

/** "Praktikum", "Projekte / Bachelorarbeit". */
export function folderName(folder: MailFolder, folders: Folders): string {
  const known = LABEL[folder];
  if (known) return known;
  const path = folders?.find((info) => info.folder === folder)?.path ?? [];
  const own = path.length > 1 && ROOTS.has(path[0]!.toLowerCase()) ? path.slice(1) : path;
  return own.join(" / ") || "Ordner";
}

/** A folder as a link's address names it; Eingang for anything that is none. */
export function folderOf(name: string | undefined): MailFolder {
  if (name && (Object.hasOwn(LABEL, name) || name.startsWith("box:"))) return name as MailFolder;
  return "inbox";
}

/** What a mail's own address says about the list it was opened from; null for all mails. */
export const filterOf = (name: string | undefined): MailFilter | null =>
  name === "unread" || name === "flagged" ? name : null;

/** Whether the mailbox has the folder. */
export const hasFolder = (folder: MailFolder, folders: Folders): boolean =>
  folders?.some((info) => info.folder === folder) ?? false;

const own = (folders: Folders): MailFolder[] =>
  (folders ?? [])
    .map((info) => info.folder)
    .filter((folder) => folder.startsWith("box:"))
    .sort((a, b) => (folderName(a, folders).toLowerCase() < folderName(b, folders).toLowerCase() ? -1 : 1));

const existing = (names: readonly MailFolder[], folders: Folders) => names.filter((name) => hasFolder(name, folders));

/** What the folder button lists. */
export const furtherFolders = (folders: Folders): MailFolder[] => [
  ...existing(["archive"], folders),
  ...own(folders),
  ...existing(["junk", "trash"], folders),
];

/**
 * Where a mail of `from` can go. Into Gesendet and Entwürfe, which hold what the student wrote, only out of the trash, where it may
 * have come from there; not into the trash, which "Löschen" says.
 */
export const moveTargets = (from: MailFolder, folders: Folders): MailFolder[] =>
  [
    ...existing(["inbox", ...(from === "trash" ? (["drafts", "sent"] as const) : []), "archive"], folders),
    ...own(folders),
    ...existing(["junk"], folders),
  ].filter((folder) => folder !== from);
