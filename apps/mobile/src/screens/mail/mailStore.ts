/**
 * What the Postfach knows while the app runs, in memory only (never in the database, a log or a backup): one list per folder and
 * filter, the search's hits, each mail's first words and the student's folders. Everything belongs to one mailbox; another login
 * starts over (`mailSession.ts`). The lists' contents change through `mailLists.ts`.
 */
import type {
  Mailbox,
  MailFailure,
  MailFilter,
  MailFolder,
  MailFolderInfo,
  MailRef,
  MailSummary,
} from "@studium-autopilot/uni";
import { useSyncExternalStore } from "react";

export interface FolderView {
  mails: readonly MailSummary[];
  /** Mails in the folder that pass the view's filter. */
  total: number | null;
  /** Unread mails in the folder, whatever the filter. */
  unseen: number | null;
  /** UID to load older mails from; null when the oldest is shown. */
  older: number | null;
  loading: "first" | "refresh" | "more" | null;
  failure: MailFailure | null;
  loadedAt: number | null;
}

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
  filter: MailFilter | null;
  /** Null while there is nothing to search for. */
  hits: FolderView | null;
  /** The server couldn't search: the hits are of the loaded mails only, by sender, recipient and subject. */
  loadedOnly: boolean;
}

export const NO_SEARCH: SearchState = { text: "", folder: "inbox", filter: null, hits: null, loadedOnly: false };

export interface MailStore {
  /** Which mailbox everything here came from. */
  source: Mailbox | null;
  /** By `viewKey`. */
  views: ReadonlyMap<string, FolderView>;
  search: SearchState;
  /** By `mailKey`: a mail's first words, "" where it has none; null where they didn't come. */
  previews: ReadonlyMap<string, string | null>;
  /** Null until the server listed them. */
  folders: readonly MailFolderInfo[] | null;
}

const emptyStore = (source: Mailbox | null): MailStore => ({
  source,
  views: new Map(),
  search: NO_SEARCH,
  previews: new Map(),
  folders: null,
});

let store = emptyStore(null);
const listeners = new Set<() => void>();

export const mailStore = (): MailStore => store;

export function updateStore(patch: Partial<MailStore>): void {
  store = { ...store, ...patch };
  for (const listener of listeners) listener();
}

export const resetStore = (source: Mailbox | null): void => updateStore(emptyStore(source));

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** What `select` reads of the store; it must return the same value while nothing it reads changed. */
export const useMailStore = <T>(select: (store: MailStore) => T): T =>
  useSyncExternalStore(
    subscribe,
    () => select(store),
    () => select(store),
  );

/** A folder's name can hold any character but a line break. */
export const viewKey = (folder: MailFolder, filter: MailFilter | null): string => `${filter ?? "all"}\n${folder}`;

/** A mail's key across folders; its number alone means another mail once the folder was made anew. */
export const mailKey = (mail: MailRef): string => `${mail.generation}:${mail.uid}\n${mail.folder}`;

export const folderView = (folder: MailFolder, filter: MailFilter | null = null): FolderView =>
  store.views.get(viewKey(folder, filter)) ?? EMPTY_VIEW;

export function setView(folder: MailFolder, filter: MailFilter | null, patch: Partial<FolderView>): void {
  const views = new Map(store.views);
  views.set(viewKey(folder, filter), { ...folderView(folder, filter), ...patch });
  updateStore({ views });
}

export const FILTERS: readonly (MailFilter | null)[] = [null, "unread", "flagged"];

/** The folder's views that exist, each with its filter. */
export const viewsOf = (folder: MailFolder): { filter: MailFilter | null; view: FolderView }[] =>
  FILTERS.flatMap((filter) => {
    const view = store.views.get(viewKey(folder, filter));
    return view ? [{ filter, view }] : [];
  });

/** One list; the caller renders again when that list changes. */
export const useFolder = (folder: MailFolder, filter: MailFilter | null = null): FolderView =>
  useMailStore((s) => s.views.get(viewKey(folder, filter)) ?? EMPTY_VIEW);

export const useSearch = (): SearchState => useMailStore((s) => s.search);
export const searchState = (): SearchState => store.search;
export const setSearch = (search: SearchState): void => updateStore({ search });
export const clearSearch = (): void => setSearch(NO_SEARCH);

export const useFolders = (): readonly MailFolderInfo[] | null => useMailStore((s) => s.folders);
