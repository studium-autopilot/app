/**
 * The Postfach's side of the data layer: which mailbox the screens talk to, and the cache for opened
 * attachments. Mails themselves stay in the screens' memory; nothing here stores, logs or reports their content.
 *
 * - Demo mode: the invented mailbox of `packages/demo`, one per demo session (the web harness's `saMail` scenario, if any).
 * - Otherwise IMAP and SMTP through the native socket module (`native/mailSockets.ts`) with the stored Uni-Login, through the
 *   mail login policy (`packages/uni`): only credentials ILIAS accepted are stored, a rejection locks every service.
 * - The number of unread mails (Philip, 23.12.: "Yes, only the number"): asked for once per start, in the foreground, as soon as
 *   ILIAS took the login in the start's refresh, beside it; else after that refresh (or none was due), in its turn among the
 *   logins. So nothing waits for it, and a password the university rejects goes out once, not to two services.
 * - Attachments open from `tmp/postfach/<random>/<name>` (Caches, never in a backup): the mail page deletes its files when it
 *   closes, the app at every launch and on signing out. A student who wants to keep one shares it ("In Dateien sichern").
 */
import { createDemoMailbox } from "@studium-autopilot/demo";
import { createImapMailbox, safeFileName, type Mailbox, type MailResult } from "@studium-autopilot/uni";
import { randomId } from "./randomId";
import { inLoginTurn, loginStoreOf, sleepFor, type Runtime } from "./runtime";

export type MailAccess =
  /** `account`: whose mailbox it is; the same student logging in again gets another mailbox of the same account. */
  | { kind: "ready"; mailbox: Mailbox; account: string }
  /** A binary without the mail module (runtime 2 and older): the Postfach comes with the next app version. */
  | { kind: "no-module" }
  | { kind: "no-login" }
  /** The university refused the stored login; nothing is sent until the student connects again. */
  | { kind: "refused" };

export const MAIL_CACHE_DIR = "tmp/postfach";

const open = new WeakMap<Runtime, { key: string; mailbox: Mailbox }>();

/** The mailbox for the current login; a new login (or leaving the demo) closes the old one first. */
export function mailAccess(rt: Runtime): MailAccess {
  const demo = rt.device.demo;
  const userName = rt.uni.login.userName;
  if (!demo && (!userName || !rt.uni.login.stored)) return closed(rt, { kind: "no-login" });
  if (!demo && rt.device.loginState.rejectedAt !== null) return closed(rt, { kind: "refused" });
  if (!demo && !rt.deps.mailSockets) return closed(rt, { kind: "no-module" });
  const key = demo ? "demo" : `live:${userName}`;
  const current = open.get(rt);
  if (current?.key === key) return { kind: "ready", mailbox: current.mailbox, account: key };
  void current?.mailbox.close();
  forgetUnread(rt);
  const mailbox = demo
    ? createDemoMailbox({
        clock: rt.deps.clock,
        sleep: sleepFor(rt),
        ...(rt.deps.demoScenarios?.mail ? { scenario: rt.deps.demoScenarios.mail } : {}),
      })
    : createImapMailbox({
        sockets: rt.deps.mailSockets!,
        credentials: { username: userName!, readPassword: () => rt.credentials.password(userName!) },
        loginStore: loginStoreOf(rt),
        clock: rt.deps.clock,
        sleep: sleepFor(rt),
        trigger: "user",
        random: rt.deps.random,
      });
  open.set(rt, { key, mailbox });
  return { kind: "ready", mailbox, account: key };
}

/** Another login's number is no longer this one's; the next start or login asks again. */
function forgetUnread(rt: Runtime): void {
  rt.mail.unread = null;
  rt.mail.asked = false;
}

/**
 * Asks the mail server for the number of unread mails, once per start; every failure leaves it "not known". Never throws.
 * `accepted`: ILIAS took the password just now, so it needs no turn among the logins, where a mail server that doesn't answer
 * would hold up Alma's.
 */
export async function countUnread(rt: Runtime, accepted = false): Promise<void> {
  if (rt.mail.asked || rt.mail.unread !== null || !rt.user.onboarded || !rt.deps.inForeground()) return;
  const access = mailAccess(rt);
  if (access.kind !== "ready") return;
  rt.mail.asked = true;
  try {
    const { mailbox } = access;
    const result = await (accepted ? mailbox.unread() : inLoginTurn(rt, () => mailbox.unread()));
    // Signed out meanwhile, or the Postfach was opened and knows better.
    if (open.get(rt)?.mailbox !== mailbox) return;
    if (result.kind === "ok") rt.mail.unread ??= result.value;
    // A rejection locked the login: the lock cards must say so.
    rt.changed();
  } catch (error) {
    rt.deps.onError?.(error, "mail");
  }
}

/** The Postfach's list knows the number now. */
export function noteUnread(rt: Runtime, count: number): void {
  if (rt.mail.unread === count || !open.has(rt)) return;
  rt.mail.unread = count;
  rt.changed();
}

function closed(rt: Runtime, access: MailAccess): MailAccess {
  void closeMailbox(rt);
  return access;
}

/** One wrapper per mailbox, so the screens can tell the mailbox of a new login from the one they listed. */
const wrapped = new WeakMap<Mailbox, Mailbox>();

/**
 * The mailbox with a new snapshot after every login that didn't happen: a rejection by the mail server locks the Uni-Login
 * (the login state changed), and Einstellungen and the lock cards must say so at once.
 */
export function emittingOnLogin(mailbox: Mailbox, changed: () => void): Mailbox {
  const known = wrapped.get(mailbox);
  if (known) return known;
  const after = <T>(result: Promise<MailResult<T>>): Promise<MailResult<T>> =>
    result.then((r) => {
      if (r.kind === "login-failed") changed();
      return r;
    });
  const wrapper: Mailbox = {
    folders: () => after(mailbox.folders()),
    list: (folder, options) => after(mailbox.list(folder, options)),
    search: (folder, text, options) => after(mailbox.search(folder, text, options)),
    previews: (mails) => after(mailbox.previews(mails)),
    unread: () => after(mailbox.unread()),
    move: (mails, to) => after(mailbox.move(mails, to)),
    takeBack: (undo) => after(mailbox.takeBack(undo)),
    mark: (mails, flag, on) => after(mailbox.mark(mails, flag, on)),
    markAllSeen: (folder) => after(mailbox.markAllSeen(folder)),
    markAnswered: (messageId) => after(mailbox.markAnswered(messageId)),
    conversation: (mail) => after(mailbox.conversation(mail)),
    open: (folder, uid) => after(mailbox.open(folder, uid)),
    attachment: (folder, uid, part) => after(mailbox.attachment(folder, uid, part)),
    senderAddresses: () => after(mailbox.senderAddresses()),
    send: (mail) => after(mailbox.send(mail)),
    saveDraft: (mail, replaces) => after(mailbox.saveDraft(mail, replaces)),
    close: () => mailbox.close(),
  };
  wrapped.set(mailbox, wrapper);
  return wrapper;
}

/** LOGOUT and forget the mailbox (signing out, leaving the demo, the Postfach idle). */
export async function closeMailbox(rt: Runtime): Promise<void> {
  const current = open.get(rt);
  open.delete(rt);
  forgetUnread(rt);
  await current?.mailbox.close().catch(() => undefined);
}

/** Writes an attachment into its own folder in the cache and returns the file's URI for the preview and the share sheet. */
export async function cacheAttachment(
  rt: Runtime,
  fileName: string,
  bytes: Uint8Array,
): Promise<{ path: string; uri: string }> {
  const path = `${MAIL_CACHE_DIR}/${randomId(rt.deps.random)}/${safeName(fileName)}`;
  await rt.deps.files.writeBytes(path, bytes);
  return { path, uri: rt.deps.files.uri(path) };
}

/** A path `cacheAttachment` made: its own folder in the cache, one file in it. */
const CACHED = /^tmp\/postfach\/[a-z0-9]+\/[^/]+$/;

/**
 * Deletes cached attachments: one mail's files, or all of them. A path `cacheAttachment` didn't make (the screens pass them back)
 * is left alone: its folder could be anything.
 */
export async function clearAttachments(rt: Runtime, paths?: readonly string[]): Promise<void> {
  if (!paths) return rt.deps.files.removeTree(MAIL_CACHE_DIR);
  for (const path of paths) {
    if (CACHED.test(path) && !path.includes(".."))
      await rt.deps.files.removeTree(path.slice(0, path.lastIndexOf("/"))).catch(() => undefined);
  }
}

/** A file name the preview can open (the documents' rules: no path or reserved characters, the extension kept). */
export function safeName(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  const extension = dot > 0 && fileName.length - dot <= 10 ? fileName.slice(dot + 1) : null;
  return safeFileName(extension ? fileName.slice(0, dot) : fileName, extension, "Anhang");
}
