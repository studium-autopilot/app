/**
 * The demo Postfach: the `Mailbox` contract over the invented mails in `mails.ts`, in memory. Opening a mail marks it read, a
 * sent mail lands in "sent" (and marks the mail it answers), a moved one gets a new number in its folder and can be taken back,
 * as on the server; attachments are small real files. Nothing leaves the device. The web harness's `saMail` (`MailScenario`) sets
 * other mails or makes an action slow or fail.
 */
import type { Clock } from "@studium-autopilot/core";
import type {
  DraftMail,
  Mailbox,
  MailFailure,
  MailFolder,
  MailListPage,
  MailPageOptions,
  MailRef,
  MailResult,
} from "@studium-autopilot/uni";
import { firstWords } from "@studium-autopilot/uni";
import { EDGE_MAILS } from "../edge/mail";
import type { MailScenario } from "../scenario";
import { DEMO_FOLDER, DEMO_MAILS, DEMO_STUDENT, type DemoMail } from "./mails";
import { manyMails } from "./many";
import {
  filesOf,
  GENERATION,
  messageOf,
  passes,
  plainText,
  refOf,
  storedFrom,
  summaryOf,
  typedBlocks,
  type Stored,
} from "./stored";

/** How long `slow` takes to send: long enough for a shot of the sheet saying "Sendet …". */
export const SLOW_SEND_MS = 3_000;

export interface DemoMailboxDeps {
  clock: Clock;
  /** Web harness only (`saMail`); default the demo's own mails, sending at once. */
  scenario?: MailScenario;
  /** Waits for `slow`'s send; without it `slow` sends at once. */
  sleep?: (ms: number) => Promise<void>;
}

function mailsOf(scenario: MailScenario | undefined): readonly DemoMail[] {
  if (scenario === "empty") return [];
  if (scenario === "one") return DEMO_MAILS.slice(0, 1);
  if (scenario === "many") return manyMails(500);
  return scenario === "edge" ? [...DEMO_MAILS, ...EDGE_MAILS] : DEMO_MAILS;
}

const ok = <T>(value: T): MailResult<T> => ({ kind: "ok", value });
const OFFLINE: MailFailure = { kind: "unavailable", error: "network" };
const NOT_FOUND: MailFailure = { kind: "not-found" };

export function createDemoMailbox(deps: DemoMailboxDeps): Mailbox {
  const { clock, scenario } = deps;
  const offline = scenario === "offline";
  const stored: Stored[] = mailsOf(scenario).map((mail) => storedFrom(mail, clock));
  for (const s of stored) {
    const first = stored.find((other) => s.mail.answers !== undefined && other.mail.uid === s.mail.answers);
    if (first) Object.assign(s, { inReplyTo: first.id, references: [first.id] });
  }
  let nextUid = 2000;

  const find = ({ folder, uid }: Pick<MailRef, "folder" | "uid">) =>
    stored.find((s) => s.place === folder && s.uid === uid) ?? null;
  const findAll = (mails: readonly Pick<MailRef, "folder" | "uid">[]) => mails.flatMap((mail) => find(mail) ?? []);
  const inFolder = (folder: MailFolder) => stored.filter((s) => s.place === folder).sort((a, b) => b.uid - a.uid);
  const unseenIn = (folder: MailFolder) => inFolder(folder).filter((s) => !s.seen).length;
  /** The newest `count` below `before`, as the server's pages. */
  const pageOf = (folder: MailFolder, mails: readonly Stored[], unseen: number | null, options: MailPageOptions) => {
    const { before, count } = options;
    const older = mails.filter((s) => before == null || s.uid < before);
    const page = older.slice(0, Math.max(1, count));
    const last = page[page.length - 1];
    return ok<MailListPage>({
      folder,
      total: mails.length,
      unseen,
      mails: page.map(summaryOf),
      older: page.length < older.length && last ? last.uid : null,
    });
  };
  const move = (s: Stored, place: MailFolder) => {
    const was = s.uid;
    s.place = place;
    s.uid = nextUid++;
    return { was, uid: s.uid };
  };
  /** A mail the student wrote, in Gesendet or Entwürfe. */
  const write = (mail: DraftMail, place: "sent" | "drafts"): Stored => {
    const uid = nextUid++;
    const written: DemoMail = {
      uid,
      folder: place,
      from: mail.from,
      to: mail.to,
      cc: mail.cc,
      subject: mail.subject,
      daysAgo: 0,
      minute: 0,
      seen: true,
      blocks: typedBlocks(mail.text),
    };
    const { inReplyTo, references, attachments: files, bcc } = mail;
    const entry = { ...storedFrom(written, clock), receivedAt: clock.now(), inReplyTo, references, files, bcc };
    stored.push(entry);
    return entry;
  };

  return {
    async folders() {
      if (offline) return OFFLINE;
      return ok([
        { folder: "inbox", path: ["INBOX"] },
        { folder: "drafts", path: ["Mail", "drafts"] },
        { folder: DEMO_FOLDER, path: ["Mail", "Praktikum"] },
        { folder: "sent", path: ["Mail", "sent"] },
        ...(scenario === "no-trash" ? [] : [{ folder: "trash" as const, path: ["Mail", "trash"] }]),
      ]);
    },

    async list(folder, options) {
      const mails = inFolder(folder).filter((s) => passes(s, options.filter));
      return pageOf(folder, mails, unseenIn(folder), options);
    },

    async search(folder, text, options) {
      if (offline) return OFFLINE;
      const words = text.toLowerCase().split(/\s+/).filter(Boolean);
      const hits = inFolder(folder).filter((s) => {
        const people = [s.mail.from, ...s.mail.to].flatMap((a) => (a ? [a.name ?? "", a.address] : []));
        const all = [...people, s.mail.subject, plainText(s.mail.blocks)].join("\n").toLowerCase();
        return passes(s, options.filter) && words.every((word) => all.includes(word));
      });
      return pageOf(folder, hits, null, options);
    },

    async previews(mails) {
      return ok(new Map(findAll(mails).map((s) => [s.uid, firstWords(s.mail.blocks)])));
    },

    async unread() {
      return offline ? OFFLINE : ok(unseenIn("inbox"));
    },

    async move(mails, to) {
      if (offline) return OFFLINE;
      if (scenario === "no-trash" && to === "trash") return { kind: "no-trash" };
      const [first] = mails;
      const found = findAll(mails);
      if (!first || !found.length) return NOT_FOUND;
      const moved = found.map((s) => move(s, to));
      if (scenario === "lost") return { kind: "interrupted" };
      if (scenario === "gone") return NOT_FOUND;
      return ok({ from: first.folder, at: to, generation: GENERATION, mails: moved });
    },

    async takeBack(undo) {
      const back = undo.mails.flatMap(({ was, uid }) => {
        const s = find({ folder: undo.at, uid });
        return s ? [{ was, uid: move(s, undo.from).uid }] : [];
      });
      return back.length ? ok({ from: undo.at, at: undo.from, generation: GENERATION, mails: back }) : NOT_FOUND;
    },

    async mark(mails, flag, on) {
      if (offline) return OFFLINE;
      const found = findAll(mails);
      for (const s of found) s[flag] = on;
      return found.length ? ok(null) : NOT_FOUND;
    },

    async markAllSeen(folder) {
      if (offline) return OFFLINE;
      const unread = inFolder(folder).filter((s) => !s.seen);
      for (const s of unread) s.seen = true;
      return ok(unread.map(refOf));
    },

    async markAnswered(messageId) {
      const s = stored.find((entry) => entry.id === messageId);
      if (s) s.answered = true;
      return ok(null);
    },

    async conversation(mail) {
      const root = mail.references[0] ?? mail.inReplyTo ?? mail.messageId ?? "";
      const others = stored.filter(
        (s) =>
          (s.place === "inbox" || s.place === "sent") &&
          s.id !== mail.messageId &&
          [s.id, s.inReplyTo, ...s.references].includes(root),
      );
      return ok(others.sort((a, b) => a.receivedAt - b.receivedAt).map(summaryOf));
    },

    async open(folder, uid) {
      const s = find({ folder, uid });
      if (!s) return NOT_FOUND;
      if (folder !== "sent" && folder !== "drafts") s.seen = true;
      return ok(messageOf(s));
    },

    async attachment(folder, uid, part) {
      const s = find({ folder, uid });
      const file = s ? filesOf(s)[Number(part) - 2] : undefined;
      return file ? ok(file.bytes) : NOT_FOUND;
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
      if (offline) return OFFLINE;
      // Sent, but the copy didn't reach Gesendet (the real IMAP APPEND failed after SMTP took the mail).
      if (scenario === "no-copy") return ok({ savedToSent: false });
      write(mail, "sent");
      return ok({ savedToSent: true });
    },

    async saveDraft(mail, replaces) {
      if (offline) return OFFLINE;
      const draft = write(mail, "drafts");
      const old = replaces && find(replaces);
      // Without a trash the old version stays, as on the server.
      if (old && scenario !== "no-trash") move(old, "trash");
      return ok(refOf(draft));
    },

    async close() {},
  };
}
