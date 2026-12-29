/**
 * The mailbox's folders: which one is the sent folder, the drafts, the trash, spam and the archive, and which are the student's own.
 */
import { MAIL_FOLDERS, MAIL_TRASH } from "../config";
import { expectOk } from "./imapCommands";
import type { ImapConnection } from "./imapConnection";
import { stringOf } from "./imapParse";
import type { MailFolder, MailFolderInfo, MainFolder } from "./types";
import { decodeMailboxName } from "./utf7";

/** The folders as the server names them; null for one it neither marks nor lists. */
export interface FolderNames extends Readonly<Record<MainFolder, string>> {
  readonly trash: string | null;
  readonly junk: string | null;
  readonly archive: string | null;
  /** Every folder that can hold mails. */
  readonly listed: readonly ListedFolder[];
}

interface ListedFolder {
  name: string;
  path: readonly string[];
  flags: readonly string[];
}

/** What spam and archive folders are called where the server marks none (the last part of the name, lower case). */
const JUNK_NAMES = new Set(["spam", "junk", "junk e-mail", "junk-e-mail"]);
const ARCHIVE_NAMES = new Set(["archive", "archives", "archiv"]);

/** Names used before the server was asked: only the inbox's is certain. */
export const UNLISTED: FolderNames = { ...MAIL_FOLDERS, trash: null, junk: null, archive: null, listed: [] };

/**
 * Sent, drafts, trash, spam and archive by SPECIAL-USE when the server marks them, else by name. The trash only when the server
 * lists that name, so a mail is never moved to a folder that isn't there.
 */
export async function resolveFolders(connection: ImapConnection): Promise<FolderNames> {
  const reply = await connection.command('LIST "" "*"', "LIST");
  expectOk(reply, "LIST");
  const listed: ListedFolder[] = [];
  for (const data of reply.data) {
    if (data.name !== "LIST") continue;
    const [flagList, separator, rawName] = data.values;
    const name = stringOf(rawName);
    if (!name) continue;
    const flags = Array.isArray(flagList) ? flagList.map((flag) => (stringOf(flag) ?? "").toLowerCase()) : [];
    if (flags.includes("\\noselect") || flags.includes("\\nonexistent")) continue;
    const mark = stringOf(separator);
    listed.push({ name, flags, path: (mark ? name.split(mark) : [name]).map(decodeMailboxName) });
  }
  const marked = (flag: string) => listed.find((folder) => folder.flags.includes(flag))?.name ?? null;
  const called = (names: ReadonlySet<string>) =>
    listed.find((folder) => names.has((folder.path[folder.path.length - 1] ?? "").toLowerCase()))?.name ?? null;
  return {
    inbox: MAIL_FOLDERS.inbox,
    sent: marked("\\sent") ?? MAIL_FOLDERS.sent,
    drafts: marked("\\drafts") ?? MAIL_FOLDERS.drafts,
    trash: marked("\\trash") ?? (listed.some((folder) => folder.name === MAIL_TRASH) ? MAIL_TRASH : null),
    junk: marked("\\junk") ?? called(JUNK_NAMES),
    archive: marked("\\archive") ?? called(ARCHIVE_NAMES),
    listed,
  };
}

const ROLES = ["inbox", "sent", "drafts", "trash", "junk", "archive"] as const;

/** The server's name for a folder; null when there is none. A folder of the student's own must be one the server listed. */
export function serverName(names: FolderNames, folder: MailFolder): string | null {
  if (!folder.startsWith("box:")) return names[folder as (typeof ROLES)[number]];
  const name = folder.slice(4);
  return names.listed.some((entry) => entry.name === name) ? name : null;
}

export function folderList(names: FolderNames): MailFolderInfo[] {
  return names.listed.map(({ name, path }) => ({
    folder:
      ROLES.find((role) => names[role] === name || (role === "inbox" && name.toUpperCase() === "INBOX")) ??
      `box:${name}`,
    path,
  }));
}

/** The student wrote what lies in these: opening a mail there marks nothing as read. */
export const isOwnWriting = (folder: MailFolder): boolean => folder === "sent" || folder === "drafts";
