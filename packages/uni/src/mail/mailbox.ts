/**
 * `Mailbox` over IMAP and SMTP. One IMAP connection, opened on the first call and kept until `close`; calls run one after the
 * other, and every command goes through the mail throttle. Every login runs through the login policy as service "mail".
 *
 * - An IMAP login that failed or was refused sticks until `close` (the next reads return the same `login-failed` without
 *   connecting), so one mailbox never tries a wrong or locked password twice. An outage doesn't stick. A send's SMTP login
 *   doesn't stick either: it is a tap each time, and the policy itself refuses a rejected password everywhere.
 * - At most one new connection per server in `MAIL_LIMITS.connectSpacingMs`. For IMAP a call that would need a second one
 *   sooner is `unavailable`; a send waits for the rest of the time instead, since a student who sends two mails in a row
 *   should see neither fail.
 * - A connection idle for longer than `MAIL_LIMITS.idleCheckMs` is checked with NOOP first, and replaced when it is gone
 *   (iOS drops sockets in the background), so the first call after a pause doesn't fail on a dead socket.
 * - A send always counts as a tap (`trigger: "user"`): it is one.
 * - The number of unread mails is asked for at the app's start, by nobody's tap: its login counts as a background one, so it
 *   never goes out in the pause after an unclear answer, and when it fails the student's own first tap is as free as before. The
 *   connection it opened ends after `MAIL_LIMITS.connectSpacingMs` unless something else used it. Not sooner: the next
 *   connection has to wait that long, so a student who opens the Postfach right after the start needs this one.
 */
import type { Clock } from "@studium-autopilot/core";
import { MAIL_LIMITS, THROTTLE } from "../config";
import { createThrottle, type Sleep, type Throttle } from "../http/throttle";
import { attemptWithPolicy, type LoginAttempt, type LoginStateStore } from "../login/attempt";
import type { Trigger } from "../login/policy";
import type { Credentials, LoginOutcome } from "../login/types";
import { isValidAddress } from "./addresses";
import { composeDraft, composeMail } from "./compose";
import { failureOf } from "./failure";
import { markAllSeen, markAnswered, markMails, moveMails, takeBack } from "./imapChanges";
import { openImap, type ImapConnection } from "./imapConnection";
import { folderList, resolveFolders, UNLISTED, type FolderNames } from "./imapFolders";
import { listPage, recentSenders, searchPage, unreadCount } from "./imapLists";
import { readAttachment, readMessage } from "./imapRead";
import { searchCriteria } from "./imapSearch";
import { appendToSent, storeDraft } from "./imapStore";
import { readConversation, readPreviews } from "./imapThreads";
import { openSmtp, type SmtpSession } from "./smtp";
import { submitMail } from "./smtpSubmit";
import type {
  Mailbox,
  MailFailure,
  MailFolder,
  MailPageOptions,
  MailResult,
  MailServer,
  MailSockets,
  OutgoingMail,
} from "./types";

export interface ImapMailboxDeps {
  sockets: MailSockets;
  credentials: Credentials;
  loginStore: LoginStateStore;
  clock: Clock;
  sleep: Sleep;
  /** How the mailbox's IMAP logins count for the policy ("background" pauses after an unclear result). */
  trigger: Trigger;
  /** Uniform in [0, 1), for Message-IDs and boundaries. */
  random(): number;
  /** Shared with other mail work; one is made from `THROTTLE.mail` when absent. */
  throttle?: Throttle;
}

const SENDER_SAMPLE = 20;

type Ready<T> = { kind: "ok"; value: T } | MailFailure;

export function createImapMailbox(deps: ImapMailboxDeps): Mailbox {
  const throttle = deps.throttle ?? createThrottle(THROTTLE.mail, { clock: deps.clock, sleep: deps.sleep });
  let connection: ImapConnection | null = null;
  let folders: FolderNames | null = null;
  let imapFailed: LoginAttempt | null = null;
  /** The open connection was made for the unread count and nothing else used it yet. */
  let onlyCounted = false;
  const lastConnect: Record<MailServer, number | null> = { imap: null, smtp: null };
  let queue: Promise<unknown> = Promise.resolve();

  const serial = <T>(work: () => Promise<T>): Promise<T> => {
    const result = queue.then(work, work);
    queue = result.catch(() => undefined);
    return result;
  };

  /** An outage during the login is `unavailable` like any other; everything else is `login-failed`. */
  const loginFailure = (attempt: LoginAttempt): MailFailure =>
    attempt.kind === "done" && attempt.outcome.kind === "unavailable"
      ? { kind: "unavailable", error: attempt.outcome.error }
      : { kind: "login-failed", attempt };

  async function login<T>(
    server: MailServer,
    trigger: Trigger,
    open: () => Promise<{ value: T | null; outcome: LoginOutcome }>,
  ): Promise<Ready<T>> {
    let value = null as T | null; // set inside the policy's callback
    const attempt = await attemptWithPolicy(
      { service: "mail", store: deps.loginStore, clock: deps.clock, trigger },
      async () => {
        lastConnect[server] = deps.clock.now();
        const opened = await open();
        value = opened.value;
        return opened.outcome;
      },
    );
    if (attempt.kind === "done" && attempt.outcome.kind === "ok" && value !== null) return { kind: "ok", value };
    return loginFailure(attempt);
  }

  async function imap(counting = false): Promise<Ready<ImapConnection>> {
    if (imapFailed) return { kind: "login-failed", attempt: imapFailed };
    if (connection && !connection.closed && deps.clock.now() - connection.lastUsedAt > MAIL_LIMITS.idleCheckMs) {
      const alive = await connection.command("NOOP", "NOOP").then(
        (reply) => reply.status === "OK",
        () => false,
      );
      if (!alive) await connection.logout();
    }
    if (connection && !connection.closed) return { kind: "ok", value: connection };
    connection = null;
    const last = lastConnect.imap;
    if (last !== null && deps.clock.now() - last < MAIL_LIMITS.connectSpacingMs)
      return { kind: "unavailable", error: null };
    let passwordSent = false;
    const ready = await login("imap", counting ? "background" : deps.trigger, async () => {
      const opened = await openImap({
        sockets: deps.sockets,
        credentials: deps.credentials,
        clock: deps.clock,
        throttle,
      });
      passwordSent =
        opened.outcome.kind === "rejected" || ("passwordSent" in opened.outcome && opened.outcome.passwordSent);
      return { value: opened.connection, outcome: opened.outcome };
    });
    if (ready.kind === "ok") {
      connection = ready.value;
      onlyCounted = counting;
    } else if (counting) {
      // No password went out (offline, refused by the policy): the student's own first tap needn't wait out the spacing.
      if (!passwordSent) lastConnect.imap = last;
    } else if (ready.kind === "login-failed") imapFailed = ready.attempt;
    return ready;
  }

  /**
   * Runs `work` on the logged-in connection; protocol trouble becomes a failure, a broken connection is let go. `counting`: for
   * the unread count (see above).
   */
  function withImap<T>(
    needFolders: boolean,
    work: (connection: ImapConnection, names: FolderNames) => Promise<MailResult<T>>,
    counting = false,
  ): Promise<MailResult<T>> {
    return serial(async () => {
      const ready = await imap(counting);
      if (!counting) onlyCounted = false;
      if (ready.kind !== "ok") return ready;
      try {
        const names = needFolders ? (folders ??= await resolveFolders(ready.value)) : (folders ?? UNLISTED);
        return await work(ready.value, names);
      } catch (error) {
        return failureOf(error);
      } finally {
        if (connection?.closed) connection = null;
      }
    });
  }

  async function smtp(): Promise<Ready<SmtpSession>> {
    const last = lastConnect.smtp;
    const wait = last === null ? 0 : last + MAIL_LIMITS.connectSpacingMs - deps.clock.now();
    if (wait > 0) await deps.sleep(wait);
    return login("smtp", "user", async () => {
      const opened = await openSmtp({ sockets: deps.sockets, credentials: deps.credentials });
      return { value: opened.session, outcome: opened.outcome };
    });
  }

  async function send(mail: OutgoingMail): Promise<MailResult<{ savedToSent: boolean }>> {
    if (!isValidAddress(mail.from.address)) return { kind: "refused", code: "501 5.1.7" };
    const recipients = [...mail.to, ...mail.cc, ...mail.bcc].map((recipient) => recipient.address);
    const invalid = recipients.filter((address) => !isValidAddress(address));
    if (invalid.length || !recipients.length) return { kind: "recipients-refused", addresses: invalid };
    const attached = mail.attachments.reduce((sum, attachment) => sum + attachment.bytes.length, 0);
    if (attached > MAIL_LIMITS.outgoingAttachmentsMaxBytes) return { kind: "too-large", bytes: attached };
    const bytes = composeMail(mail, composing);

    const release = await throttle.acquire();
    let sent: MailResult<null>;
    try {
      const session = await smtp();
      if (session.kind !== "ok") return session;
      sent = await submitMail(session.value, { from: mail.from.address, recipients: [...new Set(recipients)] }, bytes);
    } catch (error) {
      return failureOf(error);
    } finally {
      release();
    }
    if (sent.kind !== "ok") return sent;

    const ready = await imap();
    onlyCounted = false;
    if (ready.kind !== "ok") return { kind: "ok", value: { savedToSent: false } };
    try {
      folders ??= await resolveFolders(ready.value);
      return { kind: "ok", value: { savedToSent: await appendToSent(ready.value, folders, bytes) } };
    } catch {
      return { kind: "ok", value: { savedToSent: false } };
    } finally {
      if (connection?.closed) connection = null;
    }
  }

  /** The count's own connection ends unless something else used it meanwhile. */
  const endCount = async (): Promise<void> => {
    await deps.sleep(MAIL_LIMITS.connectSpacingMs);
    await serial(async () => {
      if (!onlyCounted) return;
      const open = connection;
      connection = null;
      onlyCounted = false;
      await open?.logout();
    });
  };

  const composing = { clock: deps.clock, random: () => deps.random() };
  const pageOf = (options: MailPageOptions) => ({
    before: options.before ?? null,
    count: options.count,
    filter: options.filter ?? null,
  });
  // The inbox needs no LIST; its name is fixed by IMAP.
  const listed = (folder: MailFolder): boolean => folder !== "inbox";

  return {
    // Asked anew each time: the student may have made a folder elsewhere since.
    folders: () =>
      withImap(false, async (open) => {
        folders = await resolveFolders(open);
        return { kind: "ok", value: folderList(folders) };
      }),
    unread: async () => {
      const count = await withImap(false, unreadCount, true);
      if (onlyCounted) void endCount();
      return count;
    },
    search: async (folder, text, options) => {
      const criteria = searchCriteria(text);
      if (!criteria) return { kind: "ok", value: { folder, total: 0, unseen: null, mails: [], older: null } };
      return withImap(listed(folder), (open, names) => searchPage(open, names, folder, criteria, pageOf(options)));
    },
    previews: (mails) =>
      withImap(
        mails.some((mail) => listed(mail.folder)),
        (open, names) => readPreviews(open, names, mails),
      ),
    move: (mails, to) => withImap(true, (open, names) => moveMails(open, names, mails, to)),
    takeBack: (undo) => withImap(true, (open, names) => takeBack(open, names, undo)),
    mark: (mails, flag, on) =>
      withImap(
        mails.some((mail) => listed(mail.folder)),
        (open, names) => markMails(open, names, mails, flag, on),
      ),
    markAllSeen: (folder) => withImap(listed(folder), (open, names) => markAllSeen(open, names, folder)),
    markAnswered: (messageId) => withImap(false, (open, names) => markAnswered(open, names, messageId)),
    conversation: (mail) => withImap(true, (open, names) => readConversation(open, names, mail)),
    list: (folder, options) =>
      withImap(listed(folder), (open, names) => listPage(open, names, folder, pageOf(options))),
    open: (folder, uid) =>
      withImap(listed(folder), (open, names) =>
        readMessage(open, names, folder, uid, { markSeen: true, bodyMaxBytes: MAIL_LIMITS.bodyMaxBytes }),
      ),
    attachment: (folder, uid, part) =>
      withImap(listed(folder), (open, names) =>
        readAttachment(open, names, folder, uid, part, MAIL_LIMITS.attachmentMaxBytes),
      ),
    senderAddresses: () => withImap(true, (open, names) => recentSenders(open, names, SENDER_SAMPLE)),
    send: (mail) => serial(() => send(mail)),
    saveDraft: async (mail, replaces) => {
      const attached = mail.attachments.reduce((sum, attachment) => sum + attachment.bytes.length, 0);
      if (attached > MAIL_LIMITS.outgoingAttachmentsMaxBytes) return { kind: "too-large", bytes: attached };
      const bytes = composeDraft(mail, composing);
      return withImap(true, (open, names) => storeDraft(open, names, bytes, replaces));
    },
    close: () =>
      serial(async () => {
        const open = connection;
        connection = null;
        folders = null;
        imapFailed = null;
        await open?.logout();
      }),
  };
}
