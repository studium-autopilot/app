/** Mails the app writes into the mailbox itself: the copy of a sent mail, and drafts. */
import { MailProtocolError, orInterrupted } from "./failure";
import { moveMails } from "./imapChanges";
import { quoteMailbox, type ImapConnection } from "./imapConnection";
import type { FolderNames } from "./imapFolders";
import type { MailRef, MailResult } from "./types";

/** The sent copy, marked read; true when the server stored it. */
export async function appendToSent(
  connection: ImapConnection,
  folders: FolderNames,
  bytes: Uint8Array,
): Promise<boolean> {
  const reply = await connection.append(quoteMailbox(folders.sent), "(\\Seen)", bytes);
  return reply.status === "OK";
}

/**
 * Stores a draft and only then moves the version it replaces to the trash: whatever fails in between, the student has at least one
 * of the two. An old version that is gone, or a server without a trash, changes nothing about the stored one.
 */
export async function storeDraft(
  connection: ImapConnection,
  folders: FolderNames,
  bytes: Uint8Array,
  replaces: MailRef | null,
): Promise<MailResult<MailRef | null>> {
  const reply = await orInterrupted(() => connection.append(quoteMailbox(folders.drafts), "(\\Draft \\Seen)", bytes));
  if (reply.status !== "OK") throw new MailProtocolError(`APPEND ${reply.status}`);
  const place = /^APPENDUID (\d{1,10}) (\d{1,10})$/i.exec(reply.code ?? "");
  // The draft is stored: trouble with the old version must not read as if it weren't.
  if (replaces) await moveMails(connection, folders, [replaces], "trash").catch(() => undefined);
  return {
    kind: "ok",
    value: place && { folder: "drafts", generation: Number(place[1]), uid: Number(place[2]) },
  };
}
