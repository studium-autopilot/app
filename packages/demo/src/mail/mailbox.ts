/**
 * The demo Postfach: the `Mailbox` contract over the invented mails in `mails.ts`, in memory. Opening a mail marks it read, a
 * sent mail lands in "sent" (and marks the mail it answers), attachments are small real PDFs. Nothing leaves the device. The web
 * harness's `saMail` (`MailScenario`) empties it, adds the edge mail, or makes sending slow, lose its copy or fail.
 */
import { addDays, berlinToday, berlinToUtc, type Clock } from "@studium-autopilot/core";
import type { Mailbox, MailBlock, MailFolder, MailMessage, MailResult, MailSummary } from "@studium-autopilot/uni";
import { pdfDocument } from "../documents/pdf";
import { EDGE_MAIL } from "../edge/mail";
import type { MailScenario } from "../scenario";
import { DEMO_MAILS, DEMO_STUDENT, type DemoMail } from "./mails";

/** How long `slow` takes to send: long enough for a shot of the sheet saying "Sendet …". */
export const SLOW_SEND_MS = 3_000;

export interface DemoMailboxDeps {
  clock: Clock;
  /** Web harness only (`saMail`); default the demo's eight mails, sending at once. */
  scenario?: MailScenario;
  /** Waits for `slow`'s send; without it `slow` sends at once. */
  sleep?: (ms: number) => Promise<void>;
}

function mailsOf(scenario: MailScenario | undefined): readonly DemoMail[] {
  if (scenario === "empty") return [];
  return scenario === "edge" ? [...DEMO_MAILS, EDGE_MAIL] : DEMO_MAILS;
}

const ok = <T>(value: T): MailResult<T> => ({ kind: "ok", value });

/** Today's mails arrive at their minute, but never later than ten minutes before now. */
function receivedAt(mail: DemoMail, clock: Clock): number {
  const at = berlinToUtc(addDays(berlinToday(clock), -mail.daysAgo), mail.minute);
  return mail.daysAgo === 0 ? Math.min(at, clock.now() - 10 * 60_000) : at;
}

function plainText(blocks: readonly MailBlock[]): string {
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

interface Stored {
  mail: DemoMail;
  receivedAt: number;
  seen: boolean;
  answered: boolean;
}

export function createDemoMailbox(deps: DemoMailboxDeps): Mailbox {
  const { clock, scenario } = deps;
  const stored: Stored[] = mailsOf(scenario).map((mail) => ({
    mail,
    receivedAt: receivedAt(mail, clock),
    seen: mail.seen,
    answered: mail.answered ?? false,
  }));
  let nextUid = 200;

  const summary = (s: Stored): MailSummary => ({
    uid: s.mail.uid,
    folder: s.mail.folder,
    from: s.mail.from,
    to: s.mail.to,
    subject: s.mail.subject,
    receivedAt: s.receivedAt,
    seen: s.seen,
    answered: s.answered,
    flagged: s.mail.flagged ?? false,
    hasAttachments: (s.mail.attachments?.length ?? 0) > 0,
    size: 2_000 + plainText(s.mail.blocks).length + (s.mail.attachments?.length ?? 0) * 40_000,
  });
  const find = (folder: MailFolder, uid: number) =>
    stored.find((s) => s.mail.folder === folder && s.mail.uid === uid) ?? null;
  const pdfOf = (s: Stored, index: number) => {
    const attachment = s.mail.attachments?.[index];
    return attachment ? pdfDocument(attachment.pages, { landscape: false, header: attachment.header }) : null;
  };

  return {
    async list(folder, { before, count }) {
      const inFolder = stored.filter((s) => s.mail.folder === folder).sort((a, b) => b.mail.uid - a.mail.uid);
      const older = inFolder.filter((s) => before == null || s.mail.uid < before);
      const page = older.slice(0, Math.max(1, count));
      const last = page[page.length - 1];
      return ok({
        folder,
        total: inFolder.length,
        unseen: inFolder.filter((s) => !s.seen).length,
        mails: page.map(summary),
        older: page.length < older.length && last ? last.mail.uid : null,
      });
    },

    async open(folder, uid) {
      const s = find(folder, uid);
      if (!s) return { kind: "not-found" };
      if (folder === "inbox") s.seen = true;
      const message: MailMessage = {
        summary: summary(s),
        cc: s.mail.cc ?? [],
        replyTo: [],
        messageId: `<demo-${folder}-${uid}@example.org>`,
        references: [],
        source: "plain",
        blocks: s.mail.blocks,
        text: plainText(s.mail.blocks),
        attachments: (s.mail.attachments ?? []).map((a, i) => ({
          part: String(i + 2),
          fileName: a.fileName,
          mimeType: "application/pdf",
          encodedSize: Math.ceil(((pdfOf(s, i)?.length ?? 0) * 4) / 3),
        })),
      };
      return ok(message);
    },

    async attachment(folder, uid, part) {
      const s = find(folder, uid);
      const bytes = s ? pdfOf(s, Number(part) - 2) : null;
      return bytes ? ok(bytes) : { kind: "not-found" };
    },

    async senderAddresses() {
      return ok([DEMO_STUDENT]);
    },

    async send(mail) {
      if (scenario === "slow") await deps.sleep?.(SLOW_SEND_MS);
      // The server refuses the message: nothing is sent, nothing lands in Gesendet.
      if (scenario === "fails") return { kind: "refused", code: "554" };
      const uid = nextUid++;
      const replied = stored.find(
        (s) => mail.inReplyTo !== null && `<demo-${s.mail.folder}-${s.mail.uid}@example.org>` === mail.inReplyTo,
      );
      if (replied) replied.answered = true;
      const blocks: MailBlock[] = mail.text
        .split(/\n{2,}/)
        .map((part) => part.trim())
        .filter(Boolean)
        .map((part) => ({ kind: "paragraph", spans: [{ text: part }] }));
      // Sent, but the copy didn't reach Gesendet (the real IMAP APPEND failed after SMTP took the mail).
      if (scenario === "no-copy") return ok({ savedToSent: false });
      stored.push({
        mail: {
          uid,
          folder: "sent",
          from: mail.from,
          to: mail.to,
          cc: mail.cc,
          subject: mail.subject,
          daysAgo: 0,
          minute: 0,
          seen: true,
          blocks,
        },
        receivedAt: clock.now(),
        seen: true,
        answered: false,
      });
      return ok({ savedToSent: true });
    },

    async close() {},
  };
}
