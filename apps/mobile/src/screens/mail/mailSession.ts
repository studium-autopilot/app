/**
 * What the Postfach shows while the app runs: one list per folder, loaded when the page opens and on pull, kept in memory only
 * (never in the database, a log or a backup), and the search's hits beside them (`mailSearch.ts`). What the student changes in a
 * mail (`mailChanges.ts`) changes it in every list here, so a list is right when it comes back.
 * After five minutes without a mail action the connection to the server closes (LOGOUT); the next action opens a new one.
 */
import type {
  Mailbox,
  MailFailure,
  MailFolder,
  MailMessage,
  MailRef,
  MailResult,
  MailSummary,
} from "@studium-autopilot/uni";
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

/** Mails per page, in the lists and the search. */
export const PAGE = 50;
const IDLE_MS = 5 * 60_000;
/** Opening the page again within a minute shows what is there instead of asking the server. */
const FRESH_MS = 60_000;

export const EMPTY_VIEW: FolderView = {
  mails: [],
  total: null,
  unseen: null,
  older: null,
  loading: null,
  failure: null,
  loadedAt: null,
};

/** The search in the Postfach's field: its words as typed and, from two characters on, what they found in `folder`. */
export interface SearchState {
  text: string;
  folder: MailFolder;
  /** Null while there is nothing to search for. */
  hits: FolderView | null;
  /** The server couldn't search: the hits are of the loaded mails only, by sender, recipient and subject. */
  loadedOnly: boolean;
}

const NO_SEARCH: SearchState = { text: "", folder: "inbox", hits: null, loadedOnly: false };
const NO_FOLDERS: Readonly<Record<MailFolder, FolderView>> = {
  inbox: EMPTY_VIEW,
  sent: EMPTY_VIEW,
  drafts: EMPTY_VIEW,
};

let folders = NO_FOLDERS;
let search = NO_SEARCH;
/** Which mailbox the lists came from; another one (a new login, the demo) starts over. */
let source: Mailbox | null = null;
let idle: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function publish(): void {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function set(folder: MailFolder, patch: Partial<FolderView>): void {
  folders = { ...folders, [folder]: { ...folders[folder], ...patch } };
  publish();
}

export const folderView = (folder: MailFolder): FolderView => folders[folder];
export const searchState = (): SearchState => search;

export function setSearch(next: SearchState): void {
  search = next;
  publish();
}

export function clearSearch(): void {
  setSearch(NO_SEARCH);
}

/** Whether the lists still are this mailbox's: an answer that comes after signing out is dropped. */
export const isCurrent = (mailbox: Mailbox): boolean => source === mailbox;

/** The lists for this mailbox; another one's go first. */
export function adopt(mailbox: Mailbox): void {
  if (source !== mailbox) forget(mailbox);
}

/** Every mail action goes through here: it restarts the idle timer that closes the connection. */
export function touch(mailbox: Mailbox): void {
  if (idle) clearTimeout(idle);
  idle = setTimeout(() => void mailbox.close(), IDLE_MS);
}

/** One folder's list; it re-renders when that list changes. */
export function useFolder(folder: MailFolder): FolderView {
  return useSyncExternalStore(subscribe, () => folders[folder]);
}

export function useSearch(): SearchState {
  return useSyncExternalStore(subscribe, () => search);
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
  adopt(mailbox);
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
  set(folder, {
    mails: kind === "more" ? merged(folders[folder].mails, page.mails) : merged([], page.mails),
    total: page.total,
    unseen: page.unseen,
    older: page.older,
    loading: null,
    failure: null,
    loadedAt: now,
  });
  return "done";
}

/** By arrival: a mail taken back from the trash gets a new, high UID but stands where it stood. */
export function merged(shown: readonly MailSummary[], more: readonly MailSummary[]): readonly MailSummary[] {
  const known = new Set(shown.map((mail) => mail.uid));
  return [...shown, ...more.filter((mail) => !known.has(mail.uid))].sort(
    (a, b) => b.receivedAt - a.receivedAt || b.uid - a.uid,
  );
}

/** Which lists held a mail, so it comes back to those and no other. */
export interface Places {
  /** The mail as the lists had it; null where none did. */
  mail: MailSummary | null;
  list: boolean;
  hits: boolean;
}

const isMail = (ref: Pick<MailRef, "folder" | "uid">) => (mail: MailSummary) =>
  mail.uid === ref.uid && mail.folder === ref.folder;
const count = (value: number | null, by: number) => (value === null ? null : Math.max(0, value + by));

/** Puts `next` in the mail's place in every list that holds it (null takes it out), and counts it; where it was. */
export function replaceMail(ref: Pick<MailRef, "folder" | "uid">, next: MailSummary | null): Places {
  const view = folders[ref.folder];
  const listed = view.mails.find(isMail(ref)) ?? null;
  const hit = search.hits?.mails.find(isMail(ref)) ?? null;
  const swap = (mails: readonly MailSummary[]) => mails.flatMap((m) => (isMail(ref)(m) ? (next ? [next] : []) : [m]));
  const gone = next ? 0 : -1;
  const was = listed ?? hit;
  const unread = (was && !was.seen ? -1 : 0) + (was && next && !next.seen ? 1 : 0);
  if (was)
    folders = {
      ...folders,
      [ref.folder]: {
        ...view,
        mails: listed ? swap(view.mails) : view.mails,
        total: count(view.total, gone),
        unseen: count(view.unseen, unread),
      },
    };
  if (hit && search.hits)
    search = {
      ...search,
      hits: { ...search.hits, mails: swap(search.hits.mails), total: count(search.hits.total, gone) },
    };
  publish();
  return { mail: was, list: listed !== null, hits: hit !== null };
}

/** Puts a mail back into the lists it was taken from; one loaded again meanwhile isn't doubled. */
export function insertMail(mail: MailSummary, places: Places): void {
  const view = folders[mail.folder];
  if (!view.mails.some(isMail(mail)))
    folders = {
      ...folders,
      [mail.folder]: {
        ...view,
        mails: places.list ? merged(view.mails, [mail]) : view.mails,
        total: count(view.total, 1),
        unseen: count(view.unseen, mail.seen ? 0 : 1),
      },
    };
  const { hits } = search;
  if (places.hits && hits && search.folder === mail.folder && !hits.mails.some(isMail(mail)))
    search = { ...search, hits: { ...hits, mails: merged(hits.mails, [mail]), total: count(hits.total, 1) } };
  publish();
}

/** The folder's list may be wrong (a change nobody confirmed): it loads again the next time it comes into view. */
export function outdated(folder: MailFolder): void {
  set(folder, { loadedAt: null });
}

/** The server no longer has the mail: no list shows it, and its folder loads again. */
export function mailGone(ref: Pick<MailRef, "folder" | "uid">): void {
  replaceMail(ref, null);
  outdated(ref.folder);
}

/** The mail page opened a mail: the server marked it read, the lists say so too. */
export function markSeen(ref: Pick<MailRef, "folder" | "uid">): void {
  const mail = known(ref);
  if (mail && !mail.seen) replaceMail(ref, { ...mail, seen: true });
}

/**
 * Reads a mail and tells the lists what the server has now, also when the student went on to the next mail before this one
 * came: the server marked it read all the same.
 */
export async function openMail(mailbox: Mailbox, folder: MailFolder, uid: number): Promise<MailResult<MailMessage>> {
  touch(mailbox);
  const result = await mailbox.open(folder, uid);
  if (isCurrent(mailbox)) {
    if (result.kind === "not-found") mailGone({ folder, uid });
    if (result.kind === "ok" && folder === "inbox") markSeen({ folder, uid });
  }
  return result;
}

const known = (ref: Pick<MailRef, "folder" | "uid">): MailSummary | null =>
  folders[ref.folder].mails.find(isMail(ref)) ?? search.hits?.mails.find(isMail(ref)) ?? null;

/** A mail went out: Gesendet loads again next time it opens. */
export const sentChanged = (): void => outdated("sent");

/** The last opened mails, for a reply or forward started from their page; only the newest few stay in memory. */
const opened: MailMessage[] = [];
const OPENED_KEEP = 5;

export function rememberOpened(mailbox: Mailbox, message: MailMessage): void {
  adopt(mailbox);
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
  return folders[folder].mails.find((m) => m.uid === uid) ?? search.hits?.mails.find((m) => m.uid === uid) ?? null;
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
  folders = NO_FOLDERS;
  search = NO_SEARCH;
  opened.length = 0;
  publish();
}
