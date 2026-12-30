/**
 * The Postfach's session with one mailbox: loading lists when the page opens, on pull and quietly while it stays in view,
 * opening mails, and letting everything go when another login comes. After five minutes without a mail action the connection to
 * the server closes (LOGOUT); the next action opens a new one.
 */
import type {
  Mailbox,
  MailFailure,
  MailFilter,
  MailFolder,
  MailMessage,
  MailRef,
  MailResult,
  MailSummary,
} from "@studium-autopilot/uni";
import type { RefreshOutcome } from "../../state/connections";
import { known, mailGone, markSeen, merged, outdated, underNewest } from "./mailLists";
import { loadPreviews } from "./mailPreviews";
import {
  folderView,
  mailKey,
  mailStore,
  resetStore,
  setView,
  updateStore,
  viewKey,
  type FolderView,
} from "./mailStore";

/** Mails per page, in the lists and the search. */
export const PAGE = 50;
/** The most a mailbox gives at once: a list that may be wrong is asked for as far as it is shown. */
const PAGE_MAX = 200;
const IDLE_MS = 5 * 60_000;
/** Opening the page again within a minute shows what is there instead of asking the server. */
const FRESH_MS = 60_000;

/**
 * `first` when the page opens (skipped while the last load is under a minute old), `refresh` on pull, `more` for "Ältere laden",
 * `quiet` for the look at what is new while the page stays open: it shows neither a wait nor a failure.
 */
export type LoadKind = "first" | "refresh" | "more" | "quiet";

let idle: ReturnType<typeof setTimeout> | null = null;

/** Whether the lists still are this mailbox's: an answer that comes after signing out is dropped. */
export const isCurrent = (mailbox: Mailbox): boolean => mailStore().source === mailbox;

/** The lists for this mailbox; another one's go first. */
export function adopt(mailbox: Mailbox): void {
  if (!isCurrent(mailbox)) forget(mailbox);
}

/** Every mail action goes through here: it restarts the idle timer that closes the connection. */
export function touch(mailbox: Mailbox): void {
  if (idle) clearTimeout(idle);
  idle = setTimeout(() => void mailbox.close(), IDLE_MS);
}

/** The load each list runs now, for a pull that comes while it runs. */
const running = new Map<string, Promise<RefreshOutcome>>();

/**
 * Loads a folder's list. A failure keeps the mails already shown. Resolves with "failed" when the list didn't come, also for a
 * pull that joined a load already running.
 */
export function loadFolder(
  mailbox: Mailbox,
  folder: MailFolder,
  kind: LoadKind,
  now: number,
  filter: MailFilter | null = null,
): Promise<RefreshOutcome> {
  adopt(mailbox);
  const key = viewKey(folder, filter);
  const view = folderView(folder, filter);
  if (view.loading) return running.get(key) ?? Promise.resolve("done");
  if (kind === "first" && view.loadedAt !== null && now - view.loadedAt < FRESH_MS && !view.failure)
    return Promise.resolve("done");
  if (kind === "more" && view.older === null) return Promise.resolve("done");
  // Nothing to look under yet, or a failure the student should clear: not without them.
  if (kind === "quiet" && (view.total === null || view.failure)) return Promise.resolve("done");
  const load = list(mailbox, folder, filter, kind, now, view)
    .catch((): RefreshOutcome => {
      // A throw (the connection gone mid-answer) must not leave the list loading for good.
      if (isCurrent(mailbox) && kind !== "quiet") setView(folder, filter, { loading: null });
      return "failed";
    })
    .finally(() => {
      if (running.get(key) === load) running.delete(key);
    });
  if (kind !== "quiet") running.set(key, load);
  return load;
}

async function list(
  mailbox: Mailbox,
  folder: MailFolder,
  filter: MailFilter | null,
  kind: LoadKind,
  now: number,
  view: FolderView,
): Promise<RefreshOutcome> {
  if (kind !== "quiet") setView(folder, filter, { loading: kind, failure: null });
  // A quiet look too: while the list is open the connection stays, and it closes five minutes after the last one.
  touch(mailbox);
  // A failed login sticks to the mailbox until it closes; pulling is the student's tap to try again.
  if (kind === "refresh" && view.failure?.kind === "login-failed") await mailbox.close();
  const doubtful = kind === "quiet" && view.loadedAt === null;
  const count = doubtful ? Math.min(PAGE_MAX, Math.max(PAGE, view.mails.length)) : PAGE;
  const result = await mailbox.list(folder, { before: kind === "more" ? view.older : null, count, filter });
  if (!isCurrent(mailbox)) return "done";
  if (result.kind !== "ok") {
    if (kind !== "quiet") setView(folder, filter, { loading: null, failure: result });
    return "failed";
  }
  const page = result.value;
  const shown = folderView(folder, filter);
  // A load of the student's came in between: its answer is the newer one.
  if (kind === "quiet" && shown.loading) return "done";
  const mails =
    kind === "quiet"
      ? underNewest(shown, page.mails, page.older, filter, doubtful)
      : { mails: merged(kind === "more" ? shown.mails : [], page.mails), older: page.older };
  setView(folder, filter, {
    ...mails,
    total: page.total,
    unseen: page.unseen,
    loading: null,
    failure: null,
    loadedAt: now,
  });
  void loadPreviews(mailbox, mails.mails);
  void loadFolders(mailbox, kind === "refresh");
  return "done";
}

/** Whose folders are being asked for: another login's mailbox asks for its own meanwhile. */
let asking: Mailbox | null = null;

/** The mailbox's folders, once per session and with every pull; a failure leaves them to the next list. */
async function loadFolders(mailbox: Mailbox, again: boolean): Promise<void> {
  if (asking === mailbox || (mailStore().folders && !again)) return;
  asking = mailbox;
  try {
    const result = await mailbox.folders();
    if (isCurrent(mailbox) && result.kind === "ok") updateStore({ folders: result.value });
  } catch {
    // The connection went: the next list asks again.
  } finally {
    if (asking === mailbox) asking = null;
  }
}

/** The reads that changes still under way want to hear of, by `mailKey`. */
const watching = new Set<Set<string>>();

/**
 * The mails the server marks read by opening them from now until `stop`: a change of marks that fails puts the lists back as they
 * were, but not these.
 */
export function watchReads(): { reads: ReadonlySet<string>; stop: () => void } {
  const reads = new Set<string>();
  watching.add(reads);
  return { reads, stop: () => void watching.delete(reads) };
}

/**
 * Reads a mail and tells the lists what the server has now, also when the student went on to the next mail before this one
 * came: the server marked it read all the same. `failed`: why it didn't come before, when the student asks once more.
 */
export async function openMail(
  mailbox: Mailbox,
  folder: MailFolder,
  uid: number,
  failed: MailFailure | null = null,
): Promise<MailResult<MailMessage>> {
  touch(mailbox);
  // As a pull does (`list`): a failed login sticks to the mailbox until it closes.
  if (failed?.kind === "login-failed") await mailbox.close();
  const result = await mailbox.open(folder, uid);
  if (isCurrent(mailbox)) {
    if (result.kind === "not-found") mailGone({ folder, uid });
    if (result.kind === "ok") {
      if (result.value.summary.seen) {
        for (const reads of watching) reads.add(mailKey(result.value.summary));
        markSeen({ folder, uid }, result.value.summary.flagged);
      }
      rememberOpened(mailbox, result.value);
    }
  }
  return result;
}

/** A mail went out: Gesendet loads again next time it opens. */
export const sentChanged = (): void => outdated("sent");

/** The last opened mails, for a reply or forward started from their page; only the newest few stay in memory. */
const opened: MailMessage[] = [];
const OPENED_KEEP = 5;

export function rememberOpened(mailbox: Mailbox, message: MailMessage): void {
  adopt(mailbox);
  const { folder, uid } = message.summary;
  const at = opened.findIndex((m) => m.summary.folder === folder && m.summary.uid === uid);
  if (at >= 0) opened.splice(at, 1);
  opened.unshift(message);
  opened.length = Math.min(opened.length, OPENED_KEEP);
}

/** The mail is another one now or gone (a draft kept anew, a move): opened again, it is read from the server. */
export function forgetOpened(ref: Pick<MailRef, "folder" | "uid">): void {
  const at = opened.findIndex((m) => m.summary.folder === ref.folder && m.summary.uid === ref.uid);
  if (at >= 0) opened.splice(at, 1);
}

/** A mail opened from this mailbox; never one of another login's (null before the mailbox is known). */
export function openedMail(mailbox: Mailbox | null, folder: MailFolder, uid: number): MailMessage | null {
  if (!mailbox || !isCurrent(mailbox)) return null;
  return opened.find((m) => m.summary.folder === folder && m.summary.uid === uid) ?? null;
}

/** The summary of a mail the lists know, for the mail page's head while the mail loads. */
export const knownMail = (mailbox: Mailbox | null, ref: Pick<MailRef, "folder" | "uid">): MailSummary | null =>
  mailbox && isCurrent(mailbox) ? known(ref) : null;

/**
 * The Postfach's access answered: signed out, refused or another login drops every list and opened mail of the one before at
 * once, so the next student on the device never sees them.
 */
export function followMailbox(mailbox: Mailbox | null): void {
  if (mailbox !== mailStore().source) forget(mailbox);
}

function forget(mailbox: Mailbox | null): void {
  if (idle) clearTimeout(idle);
  idle = null;
  running.clear();
  opened.length = 0;
  resetStore(mailbox);
}
