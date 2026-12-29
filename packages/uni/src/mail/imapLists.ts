/**
 * A folder's mails as pages: `UID SEARCH` lists the UIDs that fit (all, a filter's, a search's), the newest `count` below the
 * cursor are fetched with ENVELOPE and BODYSTRUCTURE. Folders with received mails are SELECTed (so opening one can set \\Seen), sent
 * and drafts are EXAMINEd.
 */
import { MAIL_FOLDERS } from "../config";
import { chooseBody, hasAttachments } from "./bodyParts";
import { MailProtocolError } from "./failure";
import { expectOk, fetch, search, select, uidSet } from "./imapCommands";
import type { FetchedMail } from "./imapFetch";
import { quoteMailbox, type ImapConnection } from "./imapConnection";
import { isOwnWriting, serverName, type FolderNames } from "./imapFolders";
import { numberOf, stringOf } from "./imapParse";
import { flowOf } from "./messageBody";
import type { MailAddress, MailFilter, MailFolder, MailListPage, MailResult, MailSummary } from "./types";

export const SUMMARY_ITEMS = "UID FLAGS INTERNALDATE RFC822.SIZE ENVELOPE BODYSTRUCTURE";
const NOT_FOUND = { kind: "not-found" } as const;
const FILTER_KEY: Readonly<Record<MailFilter, string>> = { unread: "UNSEEN", flagged: "FLAGGED" };

export function summaryOf(connection: ImapConnection, mail: FetchedMail, folder: MailFolder): MailSummary {
  const { uid, flags, internalDate, size, envelope, body } = mail;
  if (uid === null || flags === null || internalDate === null || size === null || envelope === null || body === null) {
    throw new MailProtocolError("FETCH fields");
  }
  const text = chooseBody(body);
  return {
    uid,
    folder,
    generation: connection.selected?.generation ?? 0,
    from: envelope.from[0] ?? null,
    to: envelope.to,
    subject: envelope.subject,
    receivedAt: internalDate,
    seen: flags.includes("\\seen"),
    answered: flags.includes("\\answered"),
    forwarded: flags.includes("$forwarded"),
    flagged: flags.includes("\\flagged"),
    hasAttachments: hasAttachments(body),
    size,
    textPart: text.part && {
      part: text.part.part,
      html: text.source === "html",
      encoding: text.part.encoding,
      charset: text.part.params.get("charset") ?? null,
      ...flowOf(text.part),
    },
  };
}

/** Opens a folder for its list; false when the server has none. */
async function openFolder(
  connection: ImapConnection,
  folders: FolderNames,
  folder: MailFolder,
  readOnly = isOwnWriting(folder),
): Promise<boolean> {
  const name = serverName(folders, folder);
  return name !== null && (await select(connection, name, readOnly)) !== null;
}

export async function listPage(
  connection: ImapConnection,
  folders: FolderNames,
  folder: MailFolder,
  /** `readOnly`: EXAMINE the inbox too (the probe); otherwise it is SELECTed so opening a mail can set \Seen. */
  options: { before: number | null; count: number; filter?: MailFilter | null; readOnly?: boolean },
): Promise<MailResult<MailListPage>> {
  if (!(await openFolder(connection, folders, folder, options.readOnly))) return NOT_FOUND;
  const { before, count, filter } = options;
  const unseen = await search(connection, "UNSEEN");
  if (filter) {
    const uids = filter === "unread" ? unseen : await search(connection, FILTER_KEY[filter]);
    const page = await summaries(connection, folder, uids, before, count);
    return { kind: "ok", value: { folder, total: uids.length, unseen: unseen.length, ...page } };
  }
  const uids =
    before !== null && before <= 1 ? [] : await search(connection, before !== null ? `UID 1:${before - 1}` : "ALL");
  const page = await summaries(connection, folder, uids, before, count);
  return { kind: "ok", value: { folder, total: connection.selected?.exists ?? 0, unseen: unseen.length, ...page } };
}

/** Every mail of the folder the words are in (`searchCriteria`), the newest `count` below `before`. */
export async function searchPage(
  connection: ImapConnection,
  folders: FolderNames,
  folder: MailFolder,
  criteria: readonly string[],
  options: { before: number | null; count: number; filter?: MailFilter | null },
): Promise<MailResult<MailListPage>> {
  if (!(await openFolder(connection, folders, folder))) return NOT_FOUND;
  const found = await search(connection, criteria);
  const passing = options.filter ? new Set(await search(connection, FILTER_KEY[options.filter])) : null;
  const uids = passing ? found.filter((uid) => passing.has(uid)) : found;
  const page = await summaries(connection, folder, uids, options.before, options.count);
  return { kind: "ok", value: { folder, total: uids.length, unseen: null, ...page } };
}

/** The newest `count` of `uids` below `before`, newest first, and where the next older page begins. */
export async function summaries(
  connection: ImapConnection,
  folder: MailFolder,
  uids: readonly number[],
  before: number | null,
  wantedCount: number,
): Promise<Pick<MailListPage, "mails" | "older">> {
  const count = Math.max(1, Math.min(200, Math.floor(wantedCount)));
  const below = uids.filter((uid) => before === null || uid < before).sort((a, b) => a - b);
  const page = below.slice(-count);
  if (!page.length) return { mails: [], older: null };
  const wanted = new Set(page);
  // The server may add unsolicited FETCH responses (flags another client changed, without an envelope): only the page's own count.
  const mails = (await fetch(connection, uidSet(page), SUMMARY_ITEMS))
    .filter((mail) => mail.uid !== null && wanted.has(mail.uid) && mail.envelope !== null)
    .map((mail) => summaryOf(connection, mail, folder))
    .sort((a, b) => b.uid - a.uid);
  // Every listed mail gone between SEARCH and FETCH is too unlikely to be real; an empty page would hide the folder's mail.
  if (!mails.length) throw new MailProtocolError("UID FETCH none");
  return { mails, older: below.length > page.length ? (page[0] ?? null) : null };
}

/** The inbox's unread mails as a number: STATUS opens no folder and reads no mail. */
export async function unreadCount(connection: ImapConnection): Promise<MailResult<number>> {
  const reply = await connection.command(`STATUS ${quoteMailbox(MAIL_FOLDERS.inbox)} (UNSEEN)`, "STATUS");
  expectOk(reply, "STATUS");
  const items = reply.data.find((data) => data.name === "STATUS")?.values[1];
  const list = Array.isArray(items) ? items : [];
  const at = list.findIndex((item) => (stringOf(item) ?? "").toUpperCase() === "UNSEEN");
  const count = at < 0 ? null : numberOf(list[at + 1]);
  if (count === null) throw new MailProtocolError("STATUS without UNSEEN");
  return { kind: "ok", value: count };
}

/**
 * The From of the newest `count` mails in the sent folder, most frequent first, the more recent first among equals; none when
 * there is no sent folder yet.
 */
export async function recentSenders(
  connection: ImapConnection,
  folders: FolderNames,
  count: number,
): Promise<MailResult<MailAddress[]>> {
  const exists = await select(connection, folders.sent, true);
  if (!exists) return { kind: "ok", value: [] };
  const mails = await fetch(connection, `${Math.max(1, exists - count + 1)}:${exists}`, "UID ENVELOPE", false);
  const seen = new Map<string, { address: MailAddress; count: number; rank: number }>();
  mails
    .sort((a, b) => b.sequence - a.sequence)
    .forEach((mail, rank) => {
      const from = mail.envelope?.from[0];
      if (!from) return;
      const key = from.address.toLowerCase();
      const entry = seen.get(key);
      if (entry) entry.count++;
      else seen.set(key, { address: from, count: 1, rank });
    });
  const value = [...seen.values()].sort((a, b) => b.count - a.count || a.rank - b.rank).map((entry) => entry.address);
  return { kind: "ok", value };
}
