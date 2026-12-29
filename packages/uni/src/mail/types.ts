/**
 * The mail contract: what the app's Postfach asks of a mailbox, and what a mailbox needs from the device. `createImapMailbox`
 * implements `Mailbox` over IMAP and SMTP on `MailSockets` (the app's native TLS module, Node's tls for live checks, a script in
 * tests); the demo implements `Mailbox` with an invented mailbox.
 *
 * Data only: no German text, no rendering. Mail content stays in memory; nothing here logs, stores or reports it, and failures
 * carry kinds, codes and counts, never a subject, an address or a line of a mail.
 */
import type { UniErrorKind } from "../errors";
import type { LoginAttempt } from "../login/attempt";

/** The two mail servers. Hosts and ports are fixed in `config.ts` and again in the native module; callers never name a host. */
export type MailServer = "imap" | "smtp";

/**
 * A byte stream to one mail server. "imap" is TLS from the first byte; "smtp" starts in plain text and must be upgraded with
 * `startTls` before anything but EHLO and STARTTLS is sent. The implementation verifies the server's certificate for the fixed
 * host name and never connects anywhere else.
 */
export interface MailSocket {
  write(bytes: Uint8Array): Promise<void>;
  /** The next bytes as they arrive (never empty); null once the server closed the connection. Throws `UniError` "timeout". */
  read(timeoutMs: number): Promise<Uint8Array | null>;
  /**
   * Upgrades the connection to TLS (SMTP's STARTTLS, after the server's 220). Bytes that came in plain text and are still
   * unread must never read as if they came over TLS (STARTTLS injection): the SMTP code refuses to upgrade while its reader
   * holds any; the Node socket throws `UniError` "protocol" while its queue holds any; the native socket's TLS layer takes
   * them as handshake bytes, so the handshake fails (measured).
   */
  startTls(): Promise<void>;
  close(): Promise<void>;
}

export interface MailSockets {
  /** Throws `UniError` "network" or "timeout" when the connection can't be made. */
  open(server: MailServer): Promise<MailSocket>;
}

/** The folders every uni mailbox has. */
export type MainFolder = "inbox" | "sent" | "drafts";

/**
 * A folder as the app names it. Trash, spam and archive exist only where the server has one; every other folder is the
 * student's own, by the server's name for it (`Mailbox.folders` lists them all).
 */
export type MailFolder = MainFolder | "trash" | "junk" | "archive" | `box:${string}`;

export interface MailFolderInfo {
  folder: MailFolder;
  /** The folder's decoded name, with the folders it lies in before it ("Mail", "Projekte", "Bachelorarbeit"). */
  path: readonly string[];
}

/** What a list or a search is narrowed to, by the server, so it covers the whole folder. */
export type MailFilter = "unread" | "flagged";

export interface MailPageOptions {
  /** Mails older than this UID; the newest when absent. */
  before?: number | null;
  count: number;
  filter?: MailFilter | null;
}

export interface MailAddress {
  /** The display name, decoded; null when the header has only the address. */
  name: string | null;
  address: string;
}

/** One mail and no other: a UID means the same mail only while its folder's UIDVALIDITY stays (RFC 3501 §2.3.1.1). */
export interface MailRef {
  folder: MailFolder;
  /** IMAP UID, stable within the folder. */
  uid: number;
  /** The folder's UIDVALIDITY when the mail was read. A change is only made while it is still the same. */
  generation: number;
}

export interface MailSummary extends MailRef {
  from: MailAddress | null;
  to: readonly MailAddress[];
  /** Decoded; "" when the mail has none. */
  subject: string;
  /** Arrival (IMAP INTERNALDATE), epoch ms; the Date header can lie or be missing. */
  receivedAt: number;
  seen: boolean;
  answered: boolean;
  /** Passed on by a mail program that says so ($Forwarded). */
  forwarded: boolean;
  flagged: boolean;
  /** At least one part is an attachment (BODYSTRUCTURE: disposition "attachment", or a named non-text part). */
  hasAttachments: boolean;
  /** RFC822.SIZE in bytes. */
  size: number;
  /** Where the readable text lies, for `Mailbox.previews`; null when the mail has none. */
  textPart: MailTextPart | null;
}

/** The part of a mail its readable text comes from, and how it is encoded. */
export interface MailTextPart {
  part: string;
  html: boolean;
  encoding: string;
  charset: string | null;
  /** Lines the sender's program wrapped, to be joined again (RFC 3676): `format=flowed`, and `delsp=yes`. */
  flowed: boolean;
  delSp: boolean;
}

export interface MailListPage {
  folder: MailFolder;
  /** Mails in the folder. */
  total: number;
  /** Unread mails in the folder, when the server said. */
  unseen: number | null;
  /** Newest first. */
  mails: readonly MailSummary[];
  /** Pass as `before` for the next older page; null when this page reached the oldest mail. */
  older: number | null;
}

/** A run of text inside a block: plain, or bold/italic, or a link (http, https or mailto only). */
export interface MailSpan {
  text: string;
  bold?: boolean;
  italic?: boolean;
  href?: string;
}

/**
 * The readable body as blocks, the same for plain-text and HTML mails, so the app renders one model. HTML is reduced to these:
 * no markup, styles, scripts, forms or images survive (an image becomes nothing, or its alt text as a span). `quote` is a quoted
 * reply ("> " lines or <blockquote>), `depth` its nesting; `item` a list item, `depth` its list nesting.
 */
export type MailBlock =
  | { kind: "paragraph"; spans: readonly MailSpan[] }
  | { kind: "heading"; spans: readonly MailSpan[] }
  | { kind: "item"; spans: readonly MailSpan[]; depth: number; ordinal: number | null }
  | { kind: "quote"; spans: readonly MailSpan[]; depth: number }
  | { kind: "rule" };

export interface MailAttachment {
  /** IMAP body part number ("2", "1.2"), for `Mailbox.attachment`. */
  part: string;
  /** Decoded file name; a safe default when the mail has none. */
  fileName: string;
  /** Lower case, "application/octet-stream" when unknown. */
  mimeType: string;
  /** Size of the encoded part in bytes (base64 is about 4/3 of the file). */
  encodedSize: number;
  /** Part of the text itself (a pasted screenshot, a logo) rather than a file sent along. */
  inline: boolean;
}

export interface MailMessage {
  summary: MailSummary;
  cc: readonly MailAddress[];
  /** Only the student's own drafts and sent mails carry one. */
  bcc: readonly MailAddress[];
  replyTo: readonly MailAddress[];
  /** The Message-ID header with its angle brackets, for replies. */
  messageId: string | null;
  /** The mail this one answers, by its Message-ID. */
  inReplyTo: string | null;
  references: readonly string[];
  /** Which part the blocks came from: the text/plain part, the text/html part (when there is no plain one), or none. */
  source: "plain" | "html" | "none";
  blocks: readonly MailBlock[];
  /** The body as plain text (from the same part), for quoting in a reply or forward. */
  text: string;
  /** True when the body was longer than the app reads (`MAIL_LIMITS`) and `blocks` and `text` end early. */
  truncated?: boolean;
  attachments: readonly MailAttachment[];
  /** A mailing list's way out (List-Unsubscribe): an https page, else a mailto address; null when it names none. */
  unsubscribe: string | null;
}

export interface OutgoingAttachment {
  fileName: string;
  mimeType: string;
  bytes: Uint8Array;
}

export interface OutgoingMail {
  from: MailAddress;
  to: readonly MailAddress[];
  cc: readonly MailAddress[];
  bcc: readonly MailAddress[];
  subject: string;
  /** Plain text; lines end in "\n" here and in CRLF on the wire. */
  text: string;
  /** For a reply: the original's Message-ID, and its References plus that id. */
  inReplyTo: string | null;
  references: readonly string[];
  attachments: readonly OutgoingAttachment[];
}

/** An unfinished mail: it may lack a sender, recipients and everything else. */
export type DraftMail = Omit<OutgoingMail, "from"> & { from: MailAddress | null };

/** A mail action that didn't give its value. */
export type MailFailure =
  /** The login didn't happen: refused by the policy (locked, paused) or its outcome (rejected, unclear, no credentials, …). */
  | { kind: "login-failed"; attempt: LoginAttempt }
  /** Network, timeout, or the server is unavailable ("* BYE", SMTP 421/4xx); nothing about the mailbox is known. */
  | { kind: "unavailable"; error: UniErrorKind | null }
  /** The connection ended after the server got a move or a whole mail and before it answered: it may have been done or not. */
  | { kind: "interrupted" }
  /** An answer this client doesn't know; `signature` is value-free (command and status words only). */
  | { kind: "unknown"; signature: string }
  /** The mail or part is gone (expunged meanwhile), or the server has no such folder. */
  | { kind: "not-found" }
  /** The server names no trash, or can't move a mail there without risk to others; nothing was changed. */
  | { kind: "no-trash" }
  /** Larger than the limit (attachment download, or an outgoing mail over the server's SIZE). */
  | { kind: "too-large"; bytes: number }
  /** SMTP refused these recipients (5xx on RCPT); nothing was sent. */
  | { kind: "recipients-refused"; addresses: readonly string[] }
  /** SMTP refused the sender (5xx on MAIL FROM, or on RCPT where the code names the sender) or the mail itself (after DATA); `code` is the reply code, e.g. "554 5.7.1". */
  | { kind: "refused"; code: string };

export type MailResult<T> = { kind: "ok"; value: T } | MailFailure;

export interface MailSendResult {
  /** The copy went into the sent folder ("Mail/sent"); false when SMTP accepted the mail but the APPEND failed. */
  savedToSent: boolean;
}

/** Mails that were moved, for taking them back: where they came from and where they lie now. */
export interface MailUndo {
  from: MailFolder;
  at: MailFolder;
  /** The UIDVALIDITY of the folder they lie in now. */
  generation: number;
  /** Each mail's UID before the move and now. */
  mails: readonly MovedMail[];
}

export interface MovedMail {
  was: number;
  uid: number;
}

export type MailFlag = "seen" | "flagged" | "answered" | "forwarded";

/**
 * The student's mailbox. One IMAP connection, opened on the first call and kept until `close`; commands run one at a time
 * through the mail throttle. Calls may come concurrently; they queue.
 */
export interface Mailbox {
  /** Every folder of the mailbox that holds mails, in the server's order. */
  folders(): Promise<MailResult<readonly MailFolderInfo[]>>;
  /** Newest first, `count` mails older than UID `before` (or the newest). With a filter, `total` counts what passes it. */
  list(folder: MailFolder, options: MailPageOptions): Promise<MailResult<MailListPage>>;
  /**
   * The server's search through the whole folder: mails that hold every word of `text` in the sender, the recipients, the
   * subject or the text. A page as `list` gives it, `total` being all the hits and `unseen` null.
   */
  search(folder: MailFolder, text: string, options: MailPageOptions): Promise<MailResult<MailListPage>>;
  /** The first words of these mails' texts by UID, all of one folder; marks nothing as read. */
  previews(mails: readonly MailSummary[]): Promise<MailResult<ReadonlyMap<number, string>>>;
  /** Unread mails in the inbox and nothing else (STATUS). A login it needs counts as a background one and ends soon after. */
  unread(): Promise<MailResult<number>>;
  /**
   * Moves mails of one folder to another (the trash included), never erasing one. Mails another device moved first are left
   * out; `not-found` when none is there any more. Null when the server doesn't say where they lie now.
   */
  move(mails: readonly MailRef[], to: MailFolder): Promise<MailResult<MailUndo | null>>;
  /** Moves mails back; their new places (`was`: the number before the first move), or null when the server doesn't say. */
  takeBack(undo: MailUndo): Promise<MailResult<MailUndo | null>>;
  /** Sets or clears a flag of mails of one folder. */
  mark(mails: readonly MailRef[], flag: MailFlag, on: boolean): Promise<MailResult<null>>;
  /** Marks every unread mail of the folder as read; the mails it changed. */
  markAllSeen(folder: MailFolder): Promise<MailResult<readonly MailRef[]>>;
  /** Marks the inbox's mail with this Message-ID as answered; nothing when it isn't there. */
  markAnswered(messageId: string): Promise<MailResult<null>>;
  /** The other mails of the conversation this one belongs to, from the inbox and the sent folder, oldest first. */
  conversation(mail: MailMessage): Promise<MailResult<readonly MailSummary[]>>;
  /** Headers, readable body and attachment list; marks a received mail as read, as a mail program does. */
  open(folder: MailFolder, uid: number): Promise<MailResult<MailMessage>>;
  /** The decoded bytes of one attachment, at most `MAIL_LIMITS.attachmentMaxBytes`. */
  attachment(folder: MailFolder, uid: number, part: string): Promise<MailResult<Uint8Array>>;
  /** The addresses the student sent from (From of the newest mails in the sent folder), most used first; [] when none. */
  senderAddresses(): Promise<MailResult<readonly MailAddress[]>>;
  /** SMTP submission (STARTTLS, AUTH PLAIN), then the same bytes into the sent folder, as the webmail did. */
  send(mail: OutgoingMail): Promise<MailResult<MailSendResult>>;
  /**
   * Puts an unfinished mail into the drafts folder, its Bcc included. The version it `replaces` goes to the trash only once
   * the new one is stored. Null when the server doesn't say where it lies.
   */
  saveDraft(mail: DraftMail, replaces: MailRef | null): Promise<MailResult<MailRef | null>>;
  /** LOGOUT and close; the next call connects again. */
  close(): Promise<void>;
}
