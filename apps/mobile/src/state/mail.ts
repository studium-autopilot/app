/** The Postfach action contract (`store.ts`, `services/mail.ts`). */
import type { MailAccess } from "../services/mail";

/**
 * The inbox's unread mails, asked for once when the app starts and kept right while the Postfach is used. "unknown" is no zero:
 * no login, no answer yet, or none to be had.
 */
export type UnreadMails = { kind: "unknown" } | { kind: "known"; count: number };

export interface MailSnapshot {
  unread: UnreadMails;
}

export interface MailActions {
  /** The Postfach's mailbox, or why there is none (`services/mail.ts`). */
  mailAccess(): Promise<MailAccess>;
  /** The Postfach's own list says how many are unread now. */
  noteUnread(count: number): Promise<void>;
  /** Writes an opened attachment into the cache; its URI opens in the preview and the share sheet. */
  cacheMailAttachment(fileName: string, bytes: Uint8Array): Promise<{ path: string; uri: string }>;
  /** Deletes the cached attachments a mail page opened. */
  clearMailAttachments(paths: readonly string[]): Promise<void>;
  /** The address the student's mails go out from on this device, once chosen. */
  mailFrom(): Promise<string | null>;
  setMailFrom(address: string): Promise<void>;
  /** The lines the student ends their mails with on this device; null when they set none. */
  mailSignature(): Promise<string | null>;
  /** "" removes it. */
  setMailSignature(text: string): Promise<void>;
}
