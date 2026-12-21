/**
 * What the Postfach shows while the app runs: one list per folder, loaded when the page opens and on pull, kept in memory only
 * (never in the database, a log or a backup). The mail page marks its mail read here, so the list is right when it comes back.
 * After five minutes without a mail action the connection to the server closes (LOGOUT); the next action opens a new one.
 */
import type { Mailbox, MailFailure, MailFolder, MailMessage, MailSummary } from "@studium-autopilot/uni";
import { useSyncExternalStore } from "react";
import type { RefreshOutcome } from "../../state/connections";

export interface FolderView {
  mails: readonly MailSummary[];
  total: number | null;
  unseen: number | null;
  /** UID to load older mails from; null when the oldest is shown. */
  older: number | null;
  loading: "first" | "refresh" | "more" | null;
  failure: MailFailure | null;
  loadedAt: number | null;
}

const PAGE = 50;
const IDLE_MS = 5 * 60_000;
/** Opening the page again within a minute shows what is there instead of asking the server. */
const FRESH_MS = 60_000;

const EMPTY: FolderView = {
  mails: [],
  total: null,
  unseen: null,
  older: null,
  loading: null,
  failure: null,
  loadedAt: null,
};

let folders: Readonly<Record<MailFolder, FolderView>> = { inbox: EMPTY, sent: EMPTY, drafts: EMPTY };
/** Which mailbox the lists came from; another one (a new login, the demo) starts over. */
let source: Mailbox | null = null;
let idle: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function set(folder: MailFolder, patch: Partial<FolderView>): void {
  folders = { ...folders, [folder]: { ...folders[folder], ...patch } };
  for (const listener of listeners) listener();
}

/** Every mail action goes through here: it restarts the idle timer that closes the connection. */
export function touch(mailbox: Mailbox): void {
  if (idle) clearTimeout(idle);
  idle = setTimeout(() => void mailbox.close(), IDLE_MS);
}

/** One folder's list; it re-renders when that list changes. */
export function useFolder(folder: MailFolder): FolderView {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => folders[folder],
  );
}

/** The load each folder runs now, for a pull that comes while it runs. */
let running: Partial<Record<MailFolder, Promise<RefreshOutcome>>> = {};

/**
 * Loads a folder: `first` when the page opens (skipped while the last load is under a minute old), `refresh` on pull, `more`
 * for "Ältere laden". A failure keeps the mails already shown. Resolves with "failed" when the list didn't come, also for a
 * pull that joined a load already running.
 */
export function loadFolder(
  mailbox: Mailbox,
  folder: MailFolder,
  kind: "first" | "refresh" | "more",
  now: number,
): Promise<RefreshOutcome> {
  if (source !== mailbox) forget(mailbox);
  const view = folders[folder];
  if (view.loading) return running[folder] ?? Promise.resolve("done");
  if (kind === "first" && view.loadedAt !== null && now - view.loadedAt < FRESH_MS && !view.failure)
    return Promise.resolve("done");
  if (kind === "more" && view.older === null) return Promise.resolve("done");
  const load = list(mailbox, folder, kind, now, view)
    .catch((): RefreshOutcome => {
      // A throw (the connection gone mid-answer) must not leave the list loading for good.
      if (source === mailbox) set(folder, { loading: null });
      return "failed";
    })
    .finally(() => {
      if (running[folder] === load) running = { ...running, [folder]: undefined };
    });
  running = { ...running, [folder]: load };
  return load;
}

async function list(
  mailbox: Mailbox,
  folder: MailFolder,
  kind: "first" | "refresh" | "more",
  now: number,
  view: FolderView,
): Promise<RefreshOutcome> {
  set(folder, { loading: kind, failure: null });
  // A failed login sticks to the mailbox until it closes; pulling is the student's tap to try again.
  if (kind === "refresh" && view.failure?.kind === "login-failed") await mailbox.close();
  touch(mailbox);
  const result = await mailbox.list(folder, { before: kind === "more" ? view.older : null, count: PAGE });
  if (source !== mailbox) return "done";
  if (result.kind !== "ok") {
    set(folder, { loading: null, failure: result });
    return "failed";
  }
  const page = result.value;
  const mails =
    kind === "more"
      ? [...folders[folder].mails, ...page.mails.filter((m) => !folders[folder].mails.some((o) => o.uid === m.uid))]
      : page.mails;
  set(folder, {
    mails,
    total: page.total,
    unseen: page.unseen,
    older: page.older,
    loading: null,
    failure: null,
    loadedAt: now,
  });
  return "done";
}

/** The mail page opened a mail: the server marked it read, the list says so too. */
export function markSeen(folder: MailFolder, uid: number): void {
  const view = folders[folder];
  const mail = view.mails.find((m) => m.uid === uid);
  if (!mail || mail.seen) return;
  set(folder, {
    mails: view.mails.map((m) => (m.uid === uid ? { ...m, seen: true } : m)),
    unseen: view.unseen === null ? null : Math.max(0, view.unseen - 1),
  });
}

/** A mail went out: Gesendet loads again next time it opens. */
export function sentChanged(): void {
  set("sent", { loadedAt: null });
}

/** The last opened mails, for a reply or forward started from their page; only the newest few stay in memory. */
const opened: MailMessage[] = [];
const OPENED_KEEP = 5;

export function rememberOpened(mailbox: Mailbox, message: MailMessage): void {
  if (source !== mailbox) forget(mailbox);
  const at = opened.findIndex(
    (m) => m.summary.folder === message.summary.folder && m.summary.uid === message.summary.uid,
  );
  if (at >= 0) opened.splice(at, 1);
  opened.unshift(message);
  opened.length = Math.min(opened.length, OPENED_KEEP);
}

/** A mail opened from this mailbox; never one of another login's (null before the mailbox is known). */
export function openedMail(mailbox: Mailbox | null, folder: MailFolder, uid: number): MailMessage | null {
  if (!mailbox || mailbox !== source) return null;
  return opened.find((m) => m.summary.folder === folder && m.summary.uid === uid) ?? null;
}

/** The summary of a mail the list knows, for the mail page's head while the mail loads. */
export function knownMail(mailbox: Mailbox | null, folder: MailFolder, uid: number): MailSummary | null {
  if (!mailbox || mailbox !== source) return null;
  return folders[folder].mails.find((m) => m.uid === uid) ?? null;
}

/**
 * The Postfach's access answered: signed out, refused or another login drops every list and opened mail of the one before at
 * once, so the next student on the device never sees them.
 */
export function followMailbox(mailbox: Mailbox | null): void {
  if (mailbox !== source) forget(mailbox);
}

function forget(mailbox: Mailbox | null): void {
  if (idle) clearTimeout(idle);
  idle = null;
  running = {};
  source = mailbox;
  folders = { inbox: EMPTY, sent: EMPTY, drafts: EMPTY };
  opened.length = 0;
  for (const listener of listeners) listener();
}
