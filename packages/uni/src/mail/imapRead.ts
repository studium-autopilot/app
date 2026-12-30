/**
 * One mail as its page shows it: head, readable text and attachments, and an attachment's bytes. A mail or part that is gone, or an
 * attachment over the limit, is a result.
 */
import { attachmentsOf, chooseBody, findPart } from "./bodyParts";
import { MailProtocolError } from "./failure";
import { fetch, select } from "./imapCommands";
import { headerFields, referencesOf } from "./imapFetch";
import type { ImapConnection } from "./imapConnection";
import { isOwnWriting, serverName, type FolderNames } from "./imapFolders";
import { SUMMARY_ITEMS, summaryOf } from "./imapLists";
import { unsubscribeOf } from "./listHeaders";
import { readBody } from "./messageBody";
import { decodeTransfer } from "./transferEncoding";
import type { MailFolder, MailMessage, MailResult } from "./types";

const NOT_FOUND = { kind: "not-found" } as const;

export async function readMessage(
  connection: ImapConnection,
  folders: FolderNames,
  folder: MailFolder,
  uid: number,
  options: { markSeen: boolean; bodyMaxBytes: number },
): Promise<MailResult<MailMessage>> {
  const markSeen = options.markSeen && !isOwnWriting(folder);
  const name = serverName(folders, folder);
  if (name === null || (await select(connection, name, !markSeen)) === null) return NOT_FOUND;
  const items = `${SUMMARY_ITEMS} BODY.PEEK[HEADER.FIELDS (REFERENCES LIST-UNSUBSCRIBE)]`;
  const fetched = (await fetch(connection, String(uid), items)).find(
    (mail) => mail.uid === uid && mail.envelope !== null,
  );
  if (!fetched) return NOT_FOUND;
  const summary = summaryOf(connection, fetched, folder);
  const { envelope, body: structure } = fetched;
  if (!envelope || !structure) throw new MailProtocolError("FETCH fields");
  const headers = headerFields(
    [...fetched.sections].find(([key]) => key.startsWith("BODY[HEADER.FIELDS"))?.[1] ?? null,
  );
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
    bcc: envelope.bcc,
    replyTo: envelope.replyTo,
    messageId: envelope.messageId,
    inReplyTo: envelope.inReplyTo,
    references: referencesOf(headers.get("references") ?? ""),
    source: choice.source,
    blocks: readable.blocks,
    text: readable.text,
    attachments: attachmentsOf(structure, choice.part),
    unsubscribe: unsubscribeOf(headers.get("list-unsubscribe") ?? ""),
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
  const name = serverName(folders, folder);
  if (name === null || (await select(connection, name, true)) === null) return NOT_FOUND;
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
