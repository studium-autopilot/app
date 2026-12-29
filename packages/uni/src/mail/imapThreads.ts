/**
 * What stands around a mail: the first words of the listed mails' texts, and the other mails of a conversation. Both are read with
 * BODY.PEEK or as heads only, so nothing becomes read by them.
 */
import { MAIL_LIMITS } from "../config";
import { cutText } from "./plainBlocks";
import { fetch, search, select, uidSet } from "./imapCommands";
import type { ImapConnection } from "./imapConnection";
import { isOwnWriting, serverName, type FolderNames } from "./imapFolders";
import { summaries } from "./imapLists";
import { headerKey } from "./imapSearch";
import { readTextPart } from "./messageBody";
import { spansText } from "./spans";
import type { MailFolder, MailMessage, MailResult, MailSummary } from "./types";

/** The line that names what the quote under it is ("Am Montag schrieb Anna:"), also wrapped by the program that wrote it. */
const QUOTE_INTRO = /(?:^|\n)(?:Am|On)\s[^]{0,200}?\b(?:schrieb|wrote)\b[^]{0,120}:\s*$/;

/** The first words of a text on one line, without what it quotes and the line that leads to it. */
function previewOf(part: NonNullable<MailSummary["textPart"]>, raw: Uint8Array | null): string {
  const words = readTextPart(part, raw, true)
    .blocks.flatMap((block, i, blocks) => {
      if (block.kind === "quote" || block.kind === "rule") return [];
      // With nothing under it, the quote lies beyond what was read.
      const leads = (blocks[i + 1]?.kind ?? "quote") === "quote";
      return [leads ? spansText(block.spans).replace(QUOTE_INTRO, "") : spansText(block.spans)];
    })
    .join(" ")
    // A character cut in half at the end of what was read.
    .replace(/\uFFFD+$/, "")
    .replace(/\s+/g, " ")
    .trim();
  return cutText(words, MAIL_LIMITS.previewChars).text;
}

/** One FETCH per part number: nearly every mail's text is part 1 or 1.1. */
export async function readPreviews(
  connection: ImapConnection,
  folders: FolderNames,
  mails: readonly MailSummary[],
): Promise<MailResult<ReadonlyMap<number, string>>> {
  const previews = new Map<number, string>();
  const [first] = mails;
  if (!first) return { kind: "ok", value: previews };
  const name = serverName(folders, first.folder);
  if (name === null || (await select(connection, name, isOwnWriting(first.folder))) === null)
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

/**
 * The conversation by its first mail's Message-ID, which every answer carries in References (RFC 5322 §3.6.4), and by answers to
 * this one from programs that write In-Reply-To alone. Drafts and the trash are no part of it.
 */
export async function readConversation(
  connection: ImapConnection,
  folders: FolderNames,
  mail: MailMessage,
): Promise<MailResult<readonly MailSummary[]>> {
  const root = mail.references[0] ?? mail.inReplyTo ?? mail.messageId;
  const keys = [
    ...(root ? [headerKey("REFERENCES", root), headerKey("MESSAGE-ID", root), headerKey("IN-REPLY-TO", root)] : []),
    ...(mail.messageId && mail.messageId !== root ? [headerKey("IN-REPLY-TO", mail.messageId)] : []),
    ...(mail.inReplyTo && mail.inReplyTo !== root ? [headerKey("MESSAGE-ID", mail.inReplyTo)] : []),
  ].filter((key): key is string => key !== null);
  if (!keys.length) return { kind: "ok", value: [] };
  const criteria = `${"OR ".repeat(keys.length - 1)}${keys.join(" ")}`;
  const own: MailFolder = mail.summary.folder;
  const places = new Set<MailFolder>(["inbox", "sent", ...(own === "drafts" || own === "trash" ? [] : [own])]);
  const found: MailSummary[] = [];
  for (const folder of places) {
    const name = serverName(folders, folder);
    if (name === null || (await select(connection, name, isOwnWriting(folder))) === null) continue;
    const uids = await search(connection, criteria);
    found.push(...(await summaries(connection, folder, uids, null, MAIL_LIMITS.conversationMax)).mails);
  }
  const others = found.filter((other) => other.folder !== own || other.uid !== mail.summary.uid);
  return { kind: "ok", value: others.sort((a, b) => a.receivedAt - b.receivedAt) };
}
