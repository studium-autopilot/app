/**
 * The mailbox's reads and writes as IMAP commands on a logged-in connection. Expected outcomes (a folder or mail that isn't
 * there, an attachment over the limit) are results; an answer these readers don't know throws `MailProtocolError`, so it
 * becomes `unknown`, never an empty list.
 *
 * Paging: `UID SEARCH` lists the folder's UIDs (all, or those below the `before` cursor); the newest `count` are fetched with
 * ENVELOPE and BODYSTRUCTURE. The inbox is SELECTed (so opening a mail can set \Seen), sent and drafts are EXAMINEd.
 */
import { MAIL_FOLDERS, MAIL_TRASH } from "../config";
import { attachmentsOf, chooseBody, findPart, hasAttachments } from "./bodyParts";
import { MailProtocolError } from "./failure";
import { codeWord, numberOf, stringOf } from "./imapParse";
import { fetchedMail, referencesOf, type FetchedMail } from "./imapFetch";
import { quoteMailbox, type ImapConnection, type ImapReply } from "./imapConnection";
import { readBody } from "./messageBody";
import { decodeTransfer } from "./transferEncoding";
import type { MailAddress, MailFolder, MailListPage, MailMessage, MailResult, MailSummary } from "./types";

/** The folders as the server names them; no trash when it neither marks nor lists one. */
export type FolderNames = Readonly<Record<MailFolder, string>> & { readonly trash: string | null };

const SUMMARY_ITEMS = "UID FLAGS INTERNALDATE RFC822.SIZE ENVELOPE BODYSTRUCTURE";
const NOT_FOUND = { kind: "not-found" } as const;

export function expectOk(reply: ImapReply, name: string): void {
  if (reply.status !== "OK")
    throw new MailProtocolError(`${name} ${reply.status}${codeWord(reply.code) ? ` ${codeWord(reply.code)}` : ""}`);
}

/** "3,5:9,12" for a set of UIDs. */
export function uidSet(uids: readonly number[]): string {
  const sorted = [...new Set(uids)].sort((a, b) => a - b);
  const ranges: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const from = sorted[i] ?? 0;
    let to = from;
    while (sorted[i + 1] === to + 1) to = sorted[++i] ?? to;
    ranges.push(from === to ? String(from) : `${from}:${to}`);
  }
  return ranges.join(",");
}

/**
 * Sent, drafts and trash by SPECIAL-USE (\Sent, \Drafts, \Trash) when the server marks them, else by the configured names; the
 * trash only when the server lists that name, so a mail is never moved to a folder that isn't there.
 */
export async function resolveFolders(connection: ImapConnection): Promise<FolderNames> {
  const reply = await connection.command('LIST "" "*"', "LIST");
  expectOk(reply, "LIST");
  const marked = (flag: string): string | null => {
    for (const data of reply.data) {
      if (data.name !== "LIST") continue;
      const [flags, , name] = data.values;
      const flagged = Array.isArray(flags) && flags.some((value) => (stringOf(value) ?? "").toLowerCase() === flag);
      if (flagged) return stringOf(name);
    }
    return null;
  };
  const listed = reply.data.some((data) => data.name === "LIST" && stringOf(data.values[2]) === MAIL_TRASH);
  return {
    inbox: MAIL_FOLDERS.inbox,
    sent: marked("\\sent") ?? MAIL_FOLDERS.sent,
    drafts: marked("\\drafts") ?? MAIL_FOLDERS.drafts,
    trash: marked("\\trash") ?? (listed ? MAIL_TRASH : null),
  };
}

/** SELECT or EXAMINE unless the folder is open in a fitting mode; the number of mails, or null when there is no such folder. */
export async function select(connection: ImapConnection, name: string, readOnly: boolean): Promise<number | null> {
  const open = connection.selected;
  if (open && open.name === name && (readOnly || !open.readOnly)) return open.exists;
  connection.selected = null;
  const reply = await connection.command(
    `${readOnly ? "EXAMINE" : "SELECT"} ${quoteMailbox(name)}`,
    readOnly ? "EXAMINE" : "SELECT",
  );
  if (reply.status === "NO") return null;
  expectOk(reply, readOnly ? "EXAMINE" : "SELECT");
  const exists = reply.data.find((data) => data.name === "EXISTS")?.number;
  if (exists === undefined || exists === null) throw new MailProtocolError("SELECT without EXISTS");
  const validity = reply.codes.map((code) => /^UIDVALIDITY (\d{1,10})$/i.exec(code)?.[1]).find(Boolean);
  connection.selected = { name, readOnly, exists, generation: Number(validity ?? 0) };
  return exists;
}

async function search(connection: ImapConnection, criteria: string | readonly string[]): Promise<number[]> {
  const [first = "", ...rest] = typeof criteria === "string" ? [criteria] : criteria;
  const reply = await connection.command([`UID SEARCH ${first}`, ...rest], "UID SEARCH");
  expectOk(reply, "UID SEARCH");
  const found = reply.data.filter((data) => data.name === "SEARCH");
  if (!found.length) throw new MailProtocolError("UID SEARCH without SEARCH");
  return found.flatMap((data) => data.values.map(numberOf).filter((uid): uid is number => uid !== null));
}

export async function fetch(
  connection: ImapConnection,
  set: string,
  items: string,
  byUid = true,
): Promise<FetchedMail[]> {
  const name = byUid ? "UID FETCH" : "FETCH";
  const reply = await connection.command(`${name} ${set} (${items})`, name);
  expectOk(reply, name);
  return reply.data
    .filter((data) => data.name === "FETCH" && data.number !== null)
    .map((data) => fetchedMail(data.number ?? 0, data.values));
}

function summaryOf(connection: ImapConnection, mail: FetchedMail, folder: MailFolder): MailSummary {
  const { uid, flags, internalDate, size, envelope, body } = mail;
  if (uid === null || flags === null || internalDate === null || size === null || envelope === null || body === null) {
    throw new MailProtocolError("FETCH fields");
  }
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
    flagged: flags.includes("\\flagged"),
    hasAttachments: hasAttachments(body),
    size,
  };
}

export async function listPage(
  connection: ImapConnection,
  folders: FolderNames,
  folder: MailFolder,
  /** `readOnly`: EXAMINE the inbox too (the probe); otherwise it is SELECTed so opening a mail can set \Seen. */
  options: { before: number | null; count: number; readOnly?: boolean },
): Promise<MailResult<MailListPage>> {
  if ((await select(connection, folders[folder], options.readOnly ?? folder !== "inbox")) === null) return NOT_FOUND;
  const { before, count } = options;
  const uids =
    before !== null && before <= 1 ? [] : await search(connection, before !== null ? `UID 1:${before - 1}` : "ALL");
  const unseen = (await search(connection, "UNSEEN")).length;
  const page = await summaries(connection, folder, uids, before, count);
  return { kind: "ok", value: { folder, total: connection.selected?.exists ?? 0, unseen, ...page } };
}

/** Every mail of the folder the words are in (`searchCriteria`), the newest `count` below `before`. */
export async function searchPage(
  connection: ImapConnection,
  folders: FolderNames,
  folder: MailFolder,
  criteria: readonly string[],
  options: { before: number | null; count: number },
): Promise<MailResult<MailListPage>> {
  if ((await select(connection, folders[folder], folder !== "inbox")) === null) return NOT_FOUND;
  const uids = await search(connection, criteria);
  const page = await summaries(connection, folder, uids, options.before, options.count);
  return { kind: "ok", value: { folder, total: uids.length, unseen: null, ...page } };
}

/** The newest `count` of `uids` below `before`, newest first, and where the next older page begins. */
async function summaries(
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

export async function readMessage(
  connection: ImapConnection,
  folders: FolderNames,
  folder: MailFolder,
  uid: number,
  options: { markSeen: boolean; bodyMaxBytes: number },
): Promise<MailResult<MailMessage>> {
  const markSeen = options.markSeen && folder === "inbox";
  if ((await select(connection, folders[folder], !markSeen)) === null) return NOT_FOUND;
  const fetched = (await fetch(connection, String(uid), `${SUMMARY_ITEMS} BODY.PEEK[HEADER.FIELDS (REFERENCES)]`)).find(
    (mail) => mail.uid === uid && mail.envelope !== null,
  );
  if (!fetched) return NOT_FOUND;
  const summary = summaryOf(connection, fetched, folder);
  const { envelope, body: structure } = fetched;
  if (!envelope || !structure) throw new MailProtocolError("FETCH fields");
  const references = [...fetched.sections].find(([key]) => key.startsWith("BODY[HEADER.FIELDS"))?.[1] ?? null;
  const choice = chooseBody(structure);

  let raw: Uint8Array | null = null;
  let cut = false;
  if (choice.part) {
    cut = choice.part.size > options.bodyMaxBytes;
    const section = `BODY.PEEK[${choice.part.part}]${cut ? `<0.${options.bodyMaxBytes}>` : ""}`;
    const key = `BODY[${choice.part.part}]`;
    const body = (await fetch(connection, String(uid), section)).find(
      (mail) => (mail.uid === uid || mail.uid === null) && mail.sections.has(key),
    );
    if (!body) return NOT_FOUND;
    raw = body.sections.get(key) ?? null;
  }
  const readable = readBody(choice.part, choice.source, raw, cut);

  let seen = summary.seen;
  if (markSeen && !seen) {
    const stored = await connection.command(`UID STORE ${uid} +FLAGS.SILENT (\\Seen)`, "UID STORE");
    seen = stored.status === "OK";
  }
  const message: MailMessage = {
    summary: { ...summary, seen },
    cc: envelope.cc,
    replyTo: envelope.replyTo,
    messageId: envelope.messageId,
    references: referencesOf(references),
    source: choice.source,
    blocks: readable.blocks,
    text: readable.text,
    attachments: attachmentsOf(structure, choice.part),
  };
  if (readable.truncated) message.truncated = true;
  return { kind: "ok", value: message };
}

export async function readAttachment(
  connection: ImapConnection,
  folders: FolderNames,
  folder: MailFolder,
  uid: number,
  part: string,
  maxBytes: number,
): Promise<MailResult<Uint8Array>> {
  if (!/^\d{1,4}(?:\.\d{1,4}){0,20}$/.test(part)) return NOT_FOUND;
  if ((await select(connection, folders[folder], true)) === null) return NOT_FOUND;
  const fetched = (await fetch(connection, String(uid), "UID BODYSTRUCTURE")).find(
    (mail) => mail.uid === uid && mail.body !== null,
  );
  const node = fetched?.body ? findPart(fetched.body, part) : null;
  if (!node) return NOT_FOUND;
  // base64 grows by a third; the decoded size is at most this.
  const estimate = node.encoding === "base64" ? Math.floor((node.size * 3) / 4) : node.size;
  if (estimate > maxBytes) return { kind: "too-large", bytes: estimate };
  const key = `BODY[${part}]`;
  const body = (await fetch(connection, String(uid), `BODY.PEEK[${part}]`)).find(
    (mail) => (mail.uid === uid || mail.uid === null) && mail.sections.has(key),
  );
  const raw = body?.sections.get(key);
  if (!body || raw === undefined) return NOT_FOUND;
  const bytes = decodeTransfer(raw ?? new Uint8Array(0), node.encoding);
  return bytes.length > maxBytes ? { kind: "too-large", bytes: bytes.length } : { kind: "ok", value: bytes };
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

/** The sent copy, marked read; true when the server stored it. */
export async function appendToSent(
  connection: ImapConnection,
  folders: FolderNames,
  bytes: Uint8Array,
): Promise<boolean> {
  const reply = await connection.append(quoteMailbox(folders.sent), "(\\Seen)", bytes);
  return reply.status === "OK";
}
