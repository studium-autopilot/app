/** The Postfach action contract (`store.ts`, `services/mail.ts`). */
import type { MailAccess } from "../services/mail";

export interface MailActions {
  /** The Postfach's mailbox, or why there is none (`services/mail.ts`). */
  mailAccess(): Promise<MailAccess>;
  /** Writes an opened attachment into the cache; its URI opens in the preview and the share sheet. */
  cacheMailAttachment(fileName: string, bytes: Uint8Array): Promise<{ path: string; uri: string }>;
  /** Deletes the cached attachments a mail page opened. */
  clearMailAttachments(paths: readonly string[]): Promise<void>;
  /** The address the student's mails go out from on this device, once chosen. */
  mailFrom(): Promise<string | null>;
  setMailFrom(address: string): Promise<void>;
}
