/**
 * What the student changes in the mailbox: a mail to the trash and back, its read and flagged marks.
 *
 * - A change is made to the mail the student saw or to none: the folder must still have the UIDVALIDITY the mail was read under,
 *   and the UID must still be in it; else it is `not-found` (another device moved it).
 * - Nothing is ever erased for good. A mail goes to the trash with MOVE; without MOVE it is copied there first, and only once the
 *   server confirmed the copy is the original expunged, by its UID alone (UIDPLUS). A plain EXPUNGE would erase every mail
 *   another program marked as deleted, so a server with neither gets `no-trash`, as does one that names no trash.
 */
import { MailClosedError, MailProtocolError, orInterrupted } from "./failure";
import { quoteMailbox, type ImapConnection, type ImapReply } from "./imapConnection";
import { expectOk, fetch, select, type FolderNames } from "./imapOps";
import { codeWord } from "./imapParse";
import type { MailFlag, MailRef, MailResult, MailUndo } from "./types";

const NOT_FOUND = { kind: "not-found" } as const;
const NO_TRASH = { kind: "no-trash" } as const;
const FLAGS: Readonly<Record<MailFlag, string>> = { seen: "\\Seen", flagged: "\\Flagged" };

/** Opens the folder for changes; true while it still holds the mail under the same UIDVALIDITY. */
async function holds(connection: ImapConnection, folder: string, uid: number, generation: number): Promise<boolean> {
  if ((await select(connection, folder, false)) === null) return false;
  if (!generation || connection.selected?.generation !== generation) return false;
  return (await fetch(connection, String(uid), "UID FLAGS")).some((mail) => mail.uid === uid);
}

/** Where a moved mail lies now, from COPYUID (UIDPLUS): the tagged answer's code, or an untagged one's before a MOVE's. */
function newPlace(reply: ImapReply): { uid: number; generation: number } | null {
  for (const code of [reply.code, ...reply.codes]) {
    const match = /^COPYUID (\d{1,10}) \d{1,10} (\d{1,10})$/i.exec(code ?? "");
    if (match) return { generation: Number(match[1]), uid: Number(match[2]) };
  }
  return null;
}

type Moved = { kind: "ok"; value: { uid: number; generation: number } | null } | typeof NO_TRASH;

/** Moves one mail of the selected folder. The target missing after all is `no-trash`; any other refusal is `unknown`. */
async function move(connection: ImapConnection, uid: number, target: string): Promise<Moved> {
  // The answer to the login may list no capabilities; before it the server doesn't name these two.
  if (!connection.capabilities.has("MOVE") && !connection.capabilities.has("UIDPLUS"))
    await connection.command("CAPABILITY", "CAPABILITY");
  const moves = connection.capabilities.has("MOVE");
  if (!moves && !connection.capabilities.has("UIDPLUS")) return NO_TRASH;
  if (connection.closed) throw new MailClosedError();
  const word = moves ? "UID MOVE" : "UID COPY";
  const reply = await orInterrupted(() => connection.command(`${word} ${uid} ${quoteMailbox(target)}`, word));
  if (reply.status === "NO" && ["TRYCREATE", "NONEXISTENT"].includes(codeWord(reply.code) ?? "")) return NO_TRASH;
  expectOk(reply, word);
  const place = newPlace(reply);
  if (moves) return { kind: "ok", value: place };
  // The original goes only once the copy's place is known.
  if (!place) throw new MailProtocolError("UID COPY without COPYUID");
  await orInterrupted(async () => {
    expectOk(await connection.command(`UID STORE ${uid} +FLAGS.SILENT (\\Deleted)`, "UID STORE"), "UID STORE");
    expectOk(await connection.command(`UID EXPUNGE ${uid}`, "UID EXPUNGE"), "UID EXPUNGE");
  });
  return { kind: "ok", value: place };
}

export async function removeMail(
  connection: ImapConnection,
  folders: FolderNames,
  mail: MailRef,
): Promise<MailResult<MailUndo | null>> {
  if (!folders.trash) return NO_TRASH;
  if (!(await holds(connection, folders[mail.folder], mail.uid, mail.generation))) return NOT_FOUND;
  const moved = await move(connection, mail.uid, folders.trash);
  if (moved.kind !== "ok") return moved;
  return { kind: "ok", value: moved.value && { from: mail.folder, ...moved.value } };
}

export async function takeBack(
  connection: ImapConnection,
  folders: FolderNames,
  undo: MailUndo,
): Promise<MailResult<MailRef | null>> {
  if (!folders.trash || !(await holds(connection, folders.trash, undo.uid, undo.generation))) return NOT_FOUND;
  const moved = await move(connection, undo.uid, folders[undo.from]);
  if (moved.kind !== "ok") return moved;
  return { kind: "ok", value: moved.value && { folder: undo.from, ...moved.value } };
}

export async function markMail(
  connection: ImapConnection,
  folders: FolderNames,
  mail: MailRef,
  flag: MailFlag,
  on: boolean,
): Promise<MailResult<null>> {
  if (!(await holds(connection, folders[mail.folder], mail.uid, mail.generation))) return NOT_FOUND;
  const reply = await connection.command(
    `UID STORE ${mail.uid} ${on ? "+" : "-"}FLAGS.SILENT (${FLAGS[flag]})`,
    "UID STORE",
  );
  expectOk(reply, "UID STORE");
  return { kind: "ok", value: null };
}
