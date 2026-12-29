/**
 * The demo's mails as a server would keep them: where each lies, its number there and its marks, and what a list or an opened mail
 * shows of it. The mailbox's actions on them are in `mailbox.ts`.
 */
import { addDays, berlinToday, berlinToUtc, type Clock } from "@studium-autopilot/core";
import {
  base64Decode,
  type MailAddress,
  type MailBlock,
  type MailFilter,
  type MailFolder,
  type MailMessage,
  type MailRef,
  type MailSummary,
  type OutgoingAttachment,
} from "@studium-autopilot/uni";
import { pdfDocument } from "../documents/pdf";
import type { DemoMail } from "./mails";

/** The demo's folders are never made anew. */
export const GENERATION = 1;

export interface Stored {
  mail: DemoMail;
  uid: number;
  place: MailFolder;
  receivedAt: number;
  seen: boolean;
  answered: boolean;
  forwarded: boolean;
  flagged: boolean;
  /** Its Message-ID, the same wherever it is moved. */
  id: string;
  /** The Message-IDs of the mail it answers and of the whole conversation before it, first mail first. */
  inReplyTo: string | null;
  references: readonly string[];
  /** Files of a mail the student wrote. */
  files: readonly OutgoingAttachment[];
  bcc: readonly MailAddress[];
}

const idOf = (mail: Pick<DemoMail, "folder" | "uid">): string =>
  `<demo-${mail.folder.replace(/[^a-z]/gi, "")}-${mail.uid}@example.org>`;

/** Today's mails arrive at their minute, but never later than ten minutes before now. */
function receivedAt(mail: DemoMail, clock: Clock): number {
  const at = berlinToUtc(addDays(berlinToday(clock), -mail.daysAgo), mail.minute);
  return mail.daysAgo === 0 ? Math.min(at, clock.now() - 10 * 60_000) : at;
}

export const storedFrom = (mail: DemoMail, clock: Clock): Stored => ({
  mail,
  uid: mail.uid,
  place: mail.folder,
  receivedAt: receivedAt(mail, clock),
  seen: mail.seen,
  answered: mail.answered ?? false,
  forwarded: false,
  flagged: mail.flagged ?? false,
  id: idOf(mail),
  inReplyTo: null,
  references: [],
  files: [],
  bcc: [],
});

export function plainText(blocks: readonly MailBlock[]): string {
  return blocks
    .map((block) => {
      if (block.kind === "rule") return "---";
      const text = block.spans.map((span) => span.text).join("");
      if (block.kind === "quote") return `${"> ".repeat(block.depth)}${text}`;
      if (block.kind === "item") return `${block.ordinal === null ? "-" : `${block.ordinal}.`} ${text}`;
      return text;
    })
    .join("\n\n");
}

/** The marks of a quoted line, one ">" per depth: ">> " or "> > ". */
const QUOTED = /^(?:> ?)+/;

/** What the student typed as the blocks a reader makes of it: paragraphs at blank lines, "> " lines as quotes. */
export function typedBlocks(text: string): MailBlock[] {
  return text
    .split(/\n{2,}|\n(?=>)/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part): MailBlock =>
      part.startsWith(">")
        ? {
            kind: "quote",
            spans: [{ text: part.replace(QUOTED, "") }],
            depth: (QUOTED.exec(part)?.[0] ?? "").replaceAll(" ", "").length,
          }
        : { kind: "paragraph", spans: [{ text: part }] },
    );
}

export const passes = (s: Stored, filter: MailFilter | null | undefined): boolean =>
  filter === "unread" ? !s.seen : filter === "flagged" ? s.flagged : true;

/** Every file of the mail with its bytes: PDFs made on the spot, the picture in the text, what the student attached. */
export function filesOf(s: Stored): (OutgoingAttachment & { inline: boolean })[] {
  const { attachments = [], picture } = s.mail;
  return [
    ...attachments.map((a) => ({
      fileName: a.fileName,
      mimeType: "application/pdf",
      bytes: pdfDocument(a.pages, { landscape: false, header: a.header }),
      inline: false,
    })),
    ...(picture
      ? [{ fileName: picture.fileName, mimeType: "image/png", bytes: base64Decode(picture.png), inline: true }]
      : []),
    ...s.files.map((file) => ({ ...file, inline: false })),
  ];
}

export function summaryOf(s: Stored): MailSummary {
  return {
    uid: s.uid,
    folder: s.place,
    generation: GENERATION,
    from: s.mail.from,
    to: s.mail.to,
    subject: s.mail.subject,
    receivedAt: s.receivedAt,
    seen: s.seen,
    answered: s.answered,
    forwarded: s.forwarded,
    flagged: s.flagged,
    hasAttachments: (s.mail.attachments?.length ?? 0) + s.files.length > 0,
    size: 2_000 + plainText(s.mail.blocks).length + (s.mail.attachments?.length ?? 0) * 40_000,
    textPart: { part: "1", html: false, encoding: "quoted-printable", charset: "utf-8", flowed: false, delSp: false },
  };
}

export function messageOf(s: Stored): MailMessage {
  return {
    summary: summaryOf(s),
    cc: s.mail.cc ?? [],
    bcc: s.bcc,
    replyTo: [],
    messageId: s.id,
    inReplyTo: s.inReplyTo,
    references: s.references,
    source: "plain",
    blocks: s.mail.blocks,
    text: plainText(s.mail.blocks),
    attachments: filesOf(s).map((file, i) => ({
      part: String(i + 2),
      fileName: file.fileName,
      mimeType: file.mimeType,
      encodedSize: Math.ceil((file.bytes.length * 4) / 3),
      inline: file.inline,
    })),
    unsubscribe: s.mail.unsubscribe ?? null,
  };
}

export const refOf = (s: Stored): MailRef => ({ folder: s.place, uid: s.uid, generation: GENERATION });
