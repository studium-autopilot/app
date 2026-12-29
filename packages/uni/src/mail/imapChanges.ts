/**
 * What the student changes in the mailbox: mails to another folder and back, their read and flagged marks.
 *
 * - A change is made to the mails the student saw or to none: the folder must still have the UIDVALIDITY they were read under.
 *   Those another device moved meanwhile are left out; when none is left it is `not-found`.
 * - Nothing is ever erased for good. Mails go to the trash (or another folder) with MOVE; without MOVE they are copied there first,
 *   and only once the server confirmed the copies are the originals expunged, by their UIDs alone (UIDPLUS). A plain EXPUNGE would
 *   erase every mail another program marked as deleted, so a server with neither gets `no-trash`, as does one that names no trash.
 */
import { MailClosedError, MailProtocolError, orInterrupted } from "./failure";
import { expectOk, fetch, search, select, uidSet } from "./imapCommands";
import { quoteMailbox, type ImapConnection, type ImapReply } from "./imapConnection";
import { serverName, type FolderNames } from "./imapFolders";
import { codeWord } from "./imapParse";
import { headerKey } from "./imapSearch";
import type { MailFlag, MailFolder, MailRef, MailResult, MailUndo, MovedMail } from "./types";

const NOT_FOUND = { kind: "not-found" } as const;
const NO_TRASH = { kind: "no-trash" } as const;
const FLAGS: Readonly<Record<MailFlag, string>> = {
  seen: "\\Seen",
  flagged: "\\Flagged",
  answered: "\\Answered",
  forwarded: "$Forwarded",
};

/** Opens the folder for changes; those of the mails it still holds under the same UIDVALIDITY. */
async function held(
  connection: ImapConnection,
  folder: string | null,
  uids: readonly number[],
  generation: number,
): Promise<number[]> {
  if (folder === null || !uids.length || (await select(connection, folder, false)) === null) return [];
  if (!generation || connection.selected?.generation !== generation) return [];
  const there = new Set((await fetch(connection, uidSet(uids), "UID FLAGS")).map((mail) => mail.uid));
  return uids.filter((uid) => there.has(uid));
}

/** The mails of one folder and one UIDVALIDITY; a mixed list is a bug of the caller's. */
function oneFolder(mails: readonly MailRef[]): { folder: MailFolder; generation: number; uids: number[] } | null {
  const [first] = mails;
  if (!first) return null;
  if (mails.some((mail) => mail.folder !== first.folder || mail.generation !== first.generation))
    throw new Error("mail change: mails of several folders");
  return { folder: first.folder, generation: first.generation, uids: mails.map((mail) => mail.uid) };
}

/** The largest UID there is (RFC 9051 §2.3.1.1: 32 bits). Counting past a larger number may not change it, and never ends. */
const UID_MAX = 4_294_967_295;
const isUid = (value: number): boolean => Number.isInteger(value) && value >= 1 && value <= UID_MAX;

/** "3,5:7" as single numbers, at most `max` of them; null for anything else. */
function expandSet(set: string, max: number): number[] | null {
  const out: number[] = [];
  for (const range of set.split(",")) {
    const [from = NaN, to = from] = range.split(":").map(Number);
    if (!isUid(from) || !isUid(to) || Math.abs(to - from) >= max) return null;
    for (let uid = from; from <= to ? uid <= to : uid >= to; uid += from <= to ? 1 : -1) out.push(uid);
    if (out.length > max) return null;
  }
  return out;
}

/**
 * Where moved mails lie now, from COPYUID (UIDPLUS): the tagged answer's code, or untagged ones before a MOVE's. Its two sets name
 * the mails in the same order.
 */
function newPlaces(reply: ImapReply, count: number): { generation: number; mails: MovedMail[] } | null {
  for (const code of [reply.code, ...reply.codes]) {
    const match = /^COPYUID (\d{1,10}) ([\d,:]+) ([\d,:]+)$/i.exec(code ?? "");
    if (!match) continue;
    const was = expandSet(match[2] ?? "", count);
    const now = expandSet(match[3] ?? "", count);
    if (!was || !now || was.length !== now.length) return null;
    return { generation: Number(match[1]), mails: was.map((uid, i) => ({ was: uid, uid: now[i] ?? 0 })) };
  }
  return null;
}

type Moved = { kind: "ok"; value: ReturnType<typeof newPlaces> } | typeof NO_TRASH;

/**
 * Moves mails of the selected folder. The target missing after all is `no-trash`; any other refusal is `unknown`, unless the server
 * named mails it had moved before it stopped (RFC 6851 §3.3): those are the answer.
 */
async function transfer(connection: ImapConnection, uids: readonly number[], target: string): Promise<Moved> {
  // The answer to the login may list no capabilities; before it the server doesn't name these two.
  if (!connection.capabilities.has("MOVE") && !connection.capabilities.has("UIDPLUS"))
    await connection.command("CAPABILITY", "CAPABILITY");
  const moves = connection.capabilities.has("MOVE");
  if (!moves && !connection.capabilities.has("UIDPLUS")) return NO_TRASH;
  if (connection.closed) throw new MailClosedError();
  const set = uidSet(uids);
  const word = moves ? "UID MOVE" : "UID COPY";
  const reply = await orInterrupted(() => connection.command(`${word} ${set} ${quoteMailbox(target)}`, word));
  if (reply.status === "NO" && ["TRYCREATE", "NONEXISTENT"].includes(codeWord(reply.code) ?? "")) return NO_TRASH;
  const places = newPlaces(reply, uids.length);
  if (!(moves && reply.status === "NO" && places)) expectOk(reply, word);
  if (moves) return { kind: "ok", value: places };
  // The originals go only once the copies' places are known, and only those that were copied.
  if (!places) throw new MailProtocolError("UID COPY without COPYUID");
  const copied = uidSet(places.mails.map((mail) => mail.was));
  await orInterrupted(async () => {
    expectOk(await connection.command(`UID STORE ${copied} +FLAGS.SILENT (\\Deleted)`, "UID STORE"), "UID STORE");
    expectOk(await connection.command(`UID EXPUNGE ${copied}`, "UID EXPUNGE"), "UID EXPUNGE");
  });
  return { kind: "ok", value: places };
}

export async function moveMails(
  connection: ImapConnection,
  folders: FolderNames,
  mails: readonly MailRef[],
  to: MailFolder,
): Promise<MailResult<MailUndo | null>> {
  const chosen = oneFolder(mails);
  const target = serverName(folders, to);
  if (target === null) return to === "trash" ? NO_TRASH : NOT_FOUND;
  if (!chosen || chosen.folder === to) return NOT_FOUND;
  const uids = await held(connection, serverName(folders, chosen.folder), chosen.uids, chosen.generation);
  if (!uids.length) return NOT_FOUND;
  const moved = await transfer(connection, uids, target);
  if (moved.kind !== "ok") return moved;
  return { kind: "ok", value: moved.value && { from: chosen.folder, at: to, ...moved.value } };
}

/** The mails back in the folder they came from; `was` in the answer is their number before the first move. */
export async function takeBack(
  connection: ImapConnection,
  folders: FolderNames,
  undo: MailUndo,
): Promise<MailResult<MailUndo | null>> {
  const home = serverName(folders, undo.from);
  const wanted = undo.mails.map((mail) => mail.uid);
  const uids = await held(connection, serverName(folders, undo.at), wanted, undo.generation);
  if (home === null || !uids.length) return NOT_FOUND;
  const moved = await transfer(connection, uids, home);
  if (moved.kind !== "ok") return moved;
  if (!moved.value) return { kind: "ok", value: null };
  const first = new Map(undo.mails.map((mail) => [mail.uid, mail.was]));
  return {
    kind: "ok",
    value: {
      from: undo.at,
      at: undo.from,
      generation: moved.value.generation,
      mails: moved.value.mails.map((mail) => ({ was: first.get(mail.was) ?? mail.was, uid: mail.uid })),
    },
  };
}

async function store(connection: ImapConnection, uids: readonly number[], flag: MailFlag, on: boolean): Promise<void> {
  const reply = await connection.command(
    `UID STORE ${uidSet(uids)} ${on ? "+" : "-"}FLAGS.SILENT (${FLAGS[flag]})`,
    "UID STORE",
  );
  expectOk(reply, "UID STORE");
}

export async function markMails(
  connection: ImapConnection,
  folders: FolderNames,
  mails: readonly MailRef[],
  flag: MailFlag,
  on: boolean,
): Promise<MailResult<null>> {
  const chosen = oneFolder(mails);
  if (!chosen) return NOT_FOUND;
  const uids = await held(connection, serverName(folders, chosen.folder), chosen.uids, chosen.generation);
  if (!uids.length) return NOT_FOUND;
  await store(connection, uids, flag, on);
  return { kind: "ok", value: null };
}

export async function markAllSeen(
  connection: ImapConnection,
  folders: FolderNames,
  folder: MailFolder,
): Promise<MailResult<readonly MailRef[]>> {
  const name = serverName(folders, folder);
  if (name === null || (await select(connection, name, false)) === null) return NOT_FOUND;
  const uids = await search(connection, "UNSEEN");
  if (uids.length) await store(connection, uids, "seen", true);
  const generation = connection.selected?.generation ?? 0;
  return { kind: "ok", value: uids.map((uid) => ({ folder, uid, generation })) };
}

/** For a reply written from a draft, which knows the mail it answers only by its Message-ID. */
export async function markAnswered(
  connection: ImapConnection,
  folders: FolderNames,
  messageId: string,
): Promise<MailResult<null>> {
  const key = headerKey("MESSAGE-ID", messageId);
  if (!key || (await select(connection, folders.inbox, false)) === null) return { kind: "ok", value: null };
  const uids = await search(connection, key);
  if (uids.length) await store(connection, uids, "answered", true);
  return { kind: "ok", value: null };
}
