/**
 * What stands around a mail: the first words of the listed mails' texts, and the other mails of a conversation. Both are read with
 * BODY.PEEK or as heads only, so nothing becomes read by them.
 */
import { MAIL_LIMITS } from "../config";
import { firstWords } from "./firstWords";
import { fetch, search, select, uidSet } from "./imapCommands";
import type { ImapConnection } from "./imapConnection";
import { isOwnWriting, serverName, type FolderNames } from "./imapFolders";
import { SUMMARY_ITEMS, summaryOf } from "./imapLists";
import { headerKey } from "./imapSearch";
import { readTextPart } from "./messageBody";
import type { MailFolder, MailMessage, MailResult, MailSummary } from "./types";

/** The first words in what was read of a listed mail's text. */
const previewOf = (part: NonNullable<MailSummary["textPart"]>, raw: Uint8Array | null): string =>
  firstWords(readTextPart(part, raw, true).blocks);

/** One FETCH per part number: nearly every mail's text is part 1 or 1.1. `readOnly`: EXAMINE the folder (the probe). */
export async function readPreviews(
  connection: ImapConnection,
  folders: FolderNames,
  mails: readonly MailSummary[],
  { readOnly = false }: { readOnly?: boolean } = {},
): Promise<MailResult<ReadonlyMap<number, string>>> {
  const previews = new Map<number, string>();
  const [first] = mails;
  if (!first) return { kind: "ok", value: previews };
  const name = serverName(folders, first.folder);
  if (name === null || (await select(connection, name, readOnly || isOwnWriting(first.folder))) === null)
    return { kind: "not-found" };
  // The folder was made anew: its numbers mean other mails now.
  if (connection.selected?.generation !== first.generation) return { kind: "not-found" };
  const groups = new Map<string, MailSummary[]>();
  for (const mail of mails) {
    if (!mail.textPart) previews.set(mail.uid, "");
    else {
      const bytes = mail.textPart.html ? MAIL_LIMITS.previewHtmlBytes : MAIL_LIMITS.previewBytes;
      const items = `BODY.PEEK[${mail.textPart.part}]<0.${bytes}>`;
      groups.set(items, [...(groups.get(items) ?? []), mail]);
    }
  }
  for (const [items, group] of groups) {
    const parts = new Map(group.map((mail) => [mail.uid, mail.textPart]));
    for (const fetched of await fetch(connection, uidSet([...parts.keys()]), `UID ${items}`)) {
      const part = fetched.uid === null ? null : parts.get(fetched.uid);
      const key = part && `BODY[${part.part}]`;
      if (fetched.uid !== null && part && key && fetched.sections.has(key))
        previews.set(fetched.uid, previewOf(part, fetched.sections.get(key) ?? null));
    }
  }
  return { kind: "ok", value: previews };
}

/** A mail of the conversation with the ids that link it to others. */
interface Link {
  mail: MailSummary;
  id: string | null;
  answers: string | null;
}

/** The newest mails of the open folder that fit any of the search keys, without those in `had`. */
async function linked(
  connection: ImapConnection,
  folder: MailFolder,
  keys: readonly string[],
  had: ReadonlySet<string>,
  max: number,
): Promise<Link[]> {
  const uids = (await search(connection, `${"OR ".repeat(keys.length - 1)}${keys.join(" ")}`))
    .filter((uid) => !had.has(`${folder}:${uid}`))
    .sort((a, b) => a - b)
    .slice(-max);
  if (!uids.length) return [];
  const wanted = new Set(uids);
  return (await fetch(connection, uidSet(uids), SUMMARY_ITEMS)).flatMap((mail) =>
    mail.uid !== null && wanted.has(mail.uid) && mail.envelope
      ? [{ mail: summaryOf(connection, mail, folder), id: mail.envelope.messageId, answers: mail.envelope.inReplyTo }]
      : [],
  );
}

/**
 * The conversation by its first mail's Message-ID, which every answer carries in References (RFC 5322 §3.6.4). Programs that write
 * In-Reply-To alone link each mail only to the one before it: from what was found it goes on, up and down, until nothing new comes.
 * Drafts and the trash are no part of it. `readOnly`: EXAMINE every folder (the probe).
 */
export async function readConversation(
  connection: ImapConnection,
  folders: FolderNames,
  mail: MailMessage,
  { readOnly = false }: { readOnly?: boolean } = {},
): Promise<MailResult<readonly MailSummary[]>> {
  const own: MailFolder = mail.summary.folder;
  const places = new Set<MailFolder>(["inbox", "sent", ...(own === "drafts" || own === "trash" ? [] : [own])]);
  const had = new Set([`${own}:${mail.summary.uid}`]);
  const ids = new Set([mail.messageId]);
  const asked = new Set<string>();
  const found: MailSummary[] = [];
  const root = mail.references[0] ?? mail.inReplyTo ?? mail.messageId;
  let next = root ? [headerKey("REFERENCES", root), headerKey("MESSAGE-ID", root), headerKey("IN-REPLY-TO", root)] : [];
  let links: Pick<Link, "id" | "answers">[] = [{ id: mail.messageId, answers: mail.inReplyTo }];
  while (links.length && found.length < MAIL_LIMITS.conversationMax) {
    for (const { id, answers } of links) {
      if (id) next.push(headerKey("IN-REPLY-TO", id));
      if (answers && !ids.has(answers)) next.push(headerKey("MESSAGE-ID", answers));
    }
    const keys = [...new Set(next)].filter((key): key is string => key !== null && !asked.has(key));
    if (!keys.length) break;
    for (const key of keys) asked.add(key);
    const round: Link[] = [];
    for (const folder of places) {
      const name = serverName(folders, folder);
      if (name === null || (await select(connection, name, readOnly || isOwnWriting(folder))) === null) continue;
      const room = MAIL_LIMITS.conversationMax - found.length - round.length;
      if (room > 0) round.push(...(await linked(connection, folder, keys, had, room)));
    }
    for (const link of round) {
      had.add(`${link.mail.folder}:${link.mail.uid}`);
      ids.add(link.id);
      found.push(link.mail);
    }
    links = round;
    next = [];
  }
  return { kind: "ok", value: found.sort((a, b) => a.receivedAt - b.receivedAt) };
}
