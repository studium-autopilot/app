/**
 * The demo Postfach: the `Mailbox` contract over the invented mails in `mails.ts`, in memory. Opening a mail marks it read, a
 * sent mail lands in "sent" (and marks the mail it answers), a deleted one in a trash it can be taken back from under a new
 * number, as on the server; attachments are small real PDFs. Nothing leaves the device. The web harness's `saMail`
 * (`MailScenario`) sets other mails or makes an action slow or fail.
 */
import { addDays, berlinToday, berlinToUtc, type Clock } from "@studium-autopilot/core";
import type {
  Mailbox,
  MailBlock,
  MailFailure,
  MailFolder,
  MailListPage,
  MailMessage,
  MailResult,
  MailSummary,
} from "@studium-autopilot/uni";
import { pdfDocument } from "../documents/pdf";
import { EDGE_MAIL } from "../edge/mail";
import type { MailScenario } from "../scenario";
import { DEMO_MAILS, DEMO_STUDENT, type DemoMail } from "./mails";
import { manyMails } from "./many";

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
  if (scenario === "one") return DEMO_MAILS.slice(0, 1);
  if (scenario === "many") return manyMails(500);
  return scenario === "edge" ? [...DEMO_MAILS, EDGE_MAIL] : DEMO_MAILS;
}

const ok = <T>(value: T): MailResult<T> => ({ kind: "ok", value });
const OFFLINE: MailFailure = { kind: "unavailable", error: "network" };
/** The demo's folders are never made anew. */
const GENERATION = 1;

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
  uid: number;
  place: MailFolder | "trash";
  receivedAt: number;
  seen: boolean;
  answered: boolean;
  flagged: boolean;
}

export function createDemoMailbox(deps: DemoMailboxDeps): Mailbox {
  const { clock, scenario } = deps;
  const stored: Stored[] = mailsOf(scenario).map((mail) => ({
    mail,
    uid: mail.uid,
    place: mail.folder,
    receivedAt: receivedAt(mail, clock),
    seen: mail.seen,
    answered: mail.answered ?? false,
    flagged: mail.flagged ?? false,
  }));
  let nextUid = 2000;

  const summary = (s: Stored): MailSummary => ({
    uid: s.uid,
    folder: s.place === "trash" ? s.mail.folder : s.place,
    generation: GENERATION,
    from: s.mail.from,
    to: s.mail.to,
    subject: s.mail.subject,
    receivedAt: s.receivedAt,
    seen: s.seen,
    answered: s.answered,
    flagged: s.flagged,
    hasAttachments: (s.mail.attachments?.length ?? 0) > 0,
    size: 2_000 + plainText(s.mail.blocks).length + (s.mail.attachments?.length ?? 0) * 40_000,
  });
  const find = (place: Stored["place"], uid: number) => stored.find((s) => s.place === place && s.uid === uid) ?? null;
  const inFolder = (folder: MailFolder) => stored.filter((s) => s.place === folder).sort((a, b) => b.uid - a.uid);
  /** The newest `count` below `before`, as the server's pages. */
  const pageOf = (mails: readonly Stored[], before: number | null | undefined, count: number) => {
    const older = mails.filter((s) => before == null || s.uid < before);
    const page = older.slice(0, Math.max(1, count));
    const last = page[page.length - 1];
    return { mails: page.map(summary), older: page.length < older.length && last ? last.uid : null };
  };
  const unseenIn = (folder: MailFolder) => inFolder(folder).filter((s) => !s.seen).length;
  const move = (s: Stored, place: Stored["place"]) => {
    s.place = place;
    s.uid = nextUid++;
    return { uid: s.uid, generation: GENERATION };
  };
  const pdfOf = (s: Stored, index: number) => {
    const attachment = s.mail.attachments?.[index];
    return attachment ? pdfDocument(attachment.pages, { landscape: false, header: attachment.header }) : null;
  };

  return {
    async list(folder, { before, count }) {
      const mails = inFolder(folder);
      return ok<MailListPage>({
        folder,
        total: mails.length,
        unseen: unseenIn(folder),
        ...pageOf(mails, before, count),
      });
    },

    async search(folder, text, { before, count }) {
      if (scenario === "offline") return OFFLINE;
      const words = text.toLowerCase().split(/\s+/).filter(Boolean);
      const hits = inFolder(folder).filter(({ mail }) => {
        const people = [mail.from, ...mail.to].flatMap((a) => (a ? [a.name ?? "", a.address] : []));
        const all = [...people, mail.subject, plainText(mail.blocks)].join("\n").toLowerCase();
        return words.every((word) => all.includes(word));
      });
      return ok<MailListPage>({ folder, total: hits.length, unseen: null, ...pageOf(hits, before, count) });
    },

    async unread() {
      return scenario === "offline" ? OFFLINE : ok(unseenIn("inbox"));
    },

    async remove({ folder, uid }) {
      if (scenario === "offline") return OFFLINE;
      if (scenario === "no-trash") return { kind: "no-trash" };
      const s = find(folder, uid);
      if (!s) return { kind: "not-found" };
      const place = move(s, "trash");
      if (scenario === "lost") return { kind: "interrupted" };
      return scenario === "gone" ? { kind: "not-found" } : ok({ from: folder, ...place });
    },

    async takeBack({ from, uid }) {
      const s = find("trash", uid);
      return s ? ok({ folder: from, ...move(s, from) }) : { kind: "not-found" };
    },

    async mark({ folder, uid }, flag, on) {
      if (scenario === "offline") return OFFLINE;
      const s = find(folder, uid);
      if (!s) return { kind: "not-found" };
      s[flag] = on;
      return ok(null);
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
      // Nothing is sent, nothing lands in Gesendet: the server refuses the message, a recipient or its size, or isn't reached.
      if (scenario === "fails") return { kind: "refused", code: "554" };
      if (scenario === "wrong-recipient")
        return { kind: "recipients-refused", addresses: mail.to.map((recipient) => recipient.address) };
      if (scenario === "too-large") return { kind: "too-large", bytes: 61_000_000 };
      if (scenario === "offline") return OFFLINE;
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
        uid,
        place: "sent",
        receivedAt: clock.now(),
        seen: true,
        answered: false,
        flagged: false,
      });
      return ok({ savedToSent: true });
    },

    async close() {},
  };
}
