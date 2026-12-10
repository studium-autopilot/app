/**
 * How a folder's entries are laid out by need (Philip, 11.11.: "how often a student needs that info and if it is visible when
 * needed"). Folders, sessions, files and what is material (links, tests, exercises, videos, learning modules, any type the app
 * doesn't know) stay in ILIAS order: they are what a student comes for. Places one visits in ILIAS now and then (groups to
 * join, forums, media pools, tools, wikis …) move to the folder's end, one row per kind. Empty sessions fold where the session
 * strip already shows them: the past ones, and the coming ones after the next; so do folders ILIAS shows with nothing inside
 * ("leer"; one with anything in it, even without a file, stays a row). Nothing is dropped, and nothing new or edited is folded
 * away.
 */
import type { IsoDate } from "@studium-autopilot/core";
import type { ChangeEntry, FolderContents, FolderRow, ItemEntry } from "../../state/documents";
import { entriesInOrder, type FolderEntry } from "./folderText";

/** Item types a student visits in ILIAS now and then rather than before each session. */
const PLACES: ReadonlySet<string> = new Set(["grp", "frm", "mep", "lti", "svy", "wiki", "blog", "dcl", "book", "poll", "chtr"]);

/** Fewer empty sessions or folders read fine as rows. */
const FOLD_AT = 3;

/** What folds: empty sessions that are over, or still to come after the next one, and empty folders. */
export type Fold = "past" | "coming" | "empty";

export type ListPart =
  | { kind: "entry"; entry: FolderEntry }
  /** Empty sessions or folders of one kind at the place of the first; one tap shows them. */
  | { kind: "folded"; fold: Fold; folders: readonly FolderRow[] };

/** Items of one kind at the folder's end, with the changes waiting in them (seen when the group is expanded). */
export interface KindGroup {
  type: string;
  items: readonly ItemEntry[];
  changes: readonly string[];
}

export interface FolderLayout {
  list: ListPart[];
  places: KindGroup[];
}

/** A session with nothing in it and nothing new or edited below it: its tile is muted or dashed. */
function quietSession(folder: FolderRow): boolean {
  return folder.session !== null && folder.empty && folder.change === null && folder.newItemCount + folder.textChangeCount === 0;
}

const lastDay = (folder: FolderRow) => folder.session?.endDate ?? folder.session?.date ?? "";

/** What a folder's own page shows when it shows nothing: no row, no text of the teacher's. */
export function showsNothing(contents: Pick<FolderContents, "order" | "folders" | "files" | "items" | "page">): boolean {
  return !contents.order.length && !contents.folders.length && !contents.files.length && !contents.items.length && !contents.page.length;
}

/** A folder's own contents, where the list that names it can look (`documents.folder`); null where it can't or they aren't read. */
export type InnerOf = (id: string) => Pick<FolderContents, "folders" | "files" | "items"> | null;

/**
 * A folder a student has nothing to open in, and nothing new or edited about it: one that isn't a session, read, with nothing
 * inside ("leer"), or with only a line of the teacher's in it and no file, folder or ILIAS object (`innerOf`). The real-size
 * course's "Tutorium 5: Donnerstag …" holds one sentence; among the folders with files it was a row without a count that read
 * as a mistake (module page declutter, round 3). Such folders stand behind "Weiteres"; a new or edited text brings one back.
 */
export function emptyFolder(folder: FolderRow, innerOf: InnerOf = () => null): boolean {
  if (folder.session !== null || folder.unreadable || folder.change !== null || folder.newItemCount + folder.textChangeCount > 0) return false;
  if (folder.empty) return true;
  const inner = folder.pending || folder.fileCount > 0 ? null : innerOf(folder.id);
  return inner !== null && !inner.folders.length && !inner.files.length && !inner.items.length;
}

/** The empty sessions to fold, by when, and the empty folders; the next session stays a row, so this week's is always in sight. */
function foldedFolders(folders: readonly FolderRow[], today: IsoDate, innerOf: InnerOf): Map<FolderRow, Fold> {
  const sessions = folders.filter((folder) => folder.session).sort((a, b) => (lastDay(a) < lastDay(b) ? -1 : lastDay(a) > lastDay(b) ? 1 : 0));
  const next = sessions.find((folder) => lastDay(folder) >= today);
  const past = sessions.filter((folder) => lastDay(folder) < today && quietSession(folder));
  const coming = sessions.filter((folder) => folder !== next && lastDay(folder) >= today && quietSession(folder));
  const empty = folders.filter((folder) => emptyFolder(folder, innerOf));
  const folded = new Map<FolderRow, Fold>();
  if (past.length >= FOLD_AT) for (const folder of past) folded.set(folder, "past");
  if (coming.length >= FOLD_AT) for (const folder of coming) folded.set(folder, "coming");
  if (empty.length >= FOLD_AT) for (const folder of empty) folded.set(folder, "empty");
  return folded;
}

export function folderLayout(contents: Pick<FolderContents, "order" | "folders" | "files" | "items">, today: IsoDate, innerOf: InnerOf = () => null): FolderLayout {
  const folders = new Map(contents.folders.map((folder) => [folder.id, folder]));
  const items = new Map(contents.items.map((item) => [item.id, item]));
  const folded = foldedFolders(contents.folders, today, innerOf);
  const list: ListPart[] = [];
  const places = new Map<string, ItemEntry[]>();
  for (const entry of entriesInOrder(contents)) {
    const item = entry.kind === "item" ? items.get(entry.id) : undefined;
    if (item && PLACES.has(item.type)) {
      places.set(item.type, [...(places.get(item.type) ?? []), item]);
      continue;
    }
    const folder = entry.kind === "folder" ? folders.get(entry.id) : undefined;
    const fold = folder ? folded.get(folder) : undefined;
    if (!fold) {
      list.push({ kind: "entry", entry });
      continue;
    }
    if (!list.some((part) => part.kind === "folded" && part.fold === fold)) {
      list.push({ kind: "folded", fold, folders: contents.folders.filter((one) => folded.get(one) === fold) });
    }
  }
  return {
    list,
    places: [...places].map(([type, group]) => ({ type, items: group, changes: group.flatMap((item) => (item.change ? [item.change.id] : [])) })),
  };
}

/**
 * What a folded kind row says of its items, from their properties: a forum's unread posts, the last day to join a group and how
 * many still have places. Null parts are left out.
 */
export function placeFacts(items: readonly ItemEntry[], today: IsoDate): { unread: number; joinUntil: IsoDate | null; withPlaces: number } {
  const open = items.map((item) => item.facts.joinUntil).filter((day): day is IsoDate => day !== null && day >= today).sort();
  return {
    unread: items.reduce((sum, item) => sum + (item.facts.unread ?? 0), 0),
    joinUntil: open[0] ?? null,
    withPlaces: items.filter((item) => (item.facts.freePlaces ?? 0) > 0).length,
  };
}

/** At most this many files in a subfolder show under its name on the parent's page instead of behind a row. */
export const INLINE_FILES = 8;

/**
 * A subfolder that shows as its files under its name (Obsidian's module page: "FOLIEN" over "00 Einführung … 15 S."), one tap
 * fewer: it holds only files, at most `INLINE_FILES`, and nothing of its own to say (no session, description, page text or news
 * of the folder itself, which only its row shows).
 */
export function inlineFolder(
  folder: Pick<FolderRow, "session" | "empty" | "unreadable" | "description" | "change">,
  inner: Pick<FolderContents, "folders" | "items" | "files" | "page"> | null,
): boolean {
  if (folder.session || folder.empty || folder.unreadable || folder.description || folder.change || !inner) return false;
  return !inner.folders.length && !inner.items.length && !inner.page.length && inner.files.length > 0 && inner.files.length <= INLINE_FILES;
}

/** "Neu und geändert" by need: edits first (they are what goes unnoticed), then new things, each newest first. */
export function changesByNeed(changes: readonly ChangeEntry[]): ChangeEntry[] {
  const rank = (change: ChangeEntry) => (change.kind === "new" ? 1 : 0);
  return [...changes].sort((a, b) => rank(a) - rank(b) || b.at - a.at);
}

/** Groups in order, consecutive small folders of files (`inline`) as one run each, the rest one by one. */
export function groupRuns<T extends { inline?: boolean }>(groups: readonly T[]): T[][] {
  const out: T[][] = [];
  for (const group of groups) {
    const last = out[out.length - 1];
    if (group.inline && last?.[0]?.inline) last.push(group);
    else out.push([group]);
  }
  return out;
}

/**
 * Once some groups carry a small folder's name, the folder's own rows carry one too (review s1: "Lösungen" over one group, none
 * over the next): its name, or "Weitere" on a course's top folder, whose page already names it.
 */
export function labelGroups<T extends { label?: string; inline?: boolean }>(groups: readonly T[], own: string): T[] {
  if (!groups.some((group) => group.inline)) return [...groups];
  return groups.map((group) => (group.label === undefined ? { ...group, label: own } : group));
}

/**
 * The first group under the page's head loses a label that only repeats the page's title (review o2 #19: "ÜBUNGSBLÄTTER" right
 * under "Übungsblätter"); the title above already names it, and the groups after it keep theirs.
 */
export function untitledFirst<T extends { label?: string }>(groups: readonly T[], title: string | null): T[] {
  const [first, ...rest] = groups;
  const key = (text: string) => text.trim().toLowerCase();
  if (!first || title === null || first.label === undefined || key(first.label) !== key(title)) return [...groups];
  return [{ ...first, label: undefined }, ...rest];
}

/** A group or folder of solutions by its name ("Lösungen", "Musterlösung"). */
export const holdsSolutions = (label: string | undefined) => /lösung/i.test(label ?? "");

/** Groups that hold the solutions ("Lösungen", "Musterlösung") go after the others, after the sheets they solve (review o1). */
export function solutionsLast<T extends { label?: string }>(groups: readonly T[]): T[] {
  const solves = (group: T) => holdsSolutions(group.label);
  return [...groups.filter((group) => !solves(group)), ...groups.filter(solves)];
}

/**
 * A run of small folders a teacher adds to week by week ("Übungsblatt 01" … "Übungsblatt 07") with the latest first: the sheet
 * a student came for was the last of seven groups, a screen and a half down on a phone (module page declutter, round 2). Only
 * a numbered series is turned: every folder the same name with a number that rises through the run. Any other run keeps
 * ILIAS's order; by the files' dates instead, "Vorlesungsfolien" and "Übungen" changed places whenever a file arrived.
 */
export function latestFirst<T extends { label?: string }>(run: readonly T[]): T[] {
  const parts = run.map((group) => /^(\D*)(\d+)\D*$/.exec(group.label ?? ""));
  const stem = (part: RegExpExecArray | null) => part?.[1]?.trim().toLowerCase();
  const number = (part: RegExpExecArray | null | undefined) => Number(part?.[2]);
  const series = run.length > 1 && parts.every((part, i) => part !== null && stem(part) === stem(parts[0] ?? null) && (i === 0 || number(part) > number(parts[i - 1])));
  return series ? [...run].reverse() : [...run];
}

/** A group's label that only repeats its first row ("ÜBUNGSBLATT 01" over "Übungsblatt 01"): the row says it (round 2). */
export function repeatsFirstRow(label: string | undefined, firstRow: string | undefined): boolean {
  const key = (text: string) => text.trim().toLowerCase();
  return label !== undefined && firstRow !== undefined && key(label) === key(firstRow);
}

/**
 * What a folder's page shows as rows with their own "neu" and "Text geändert" ("file:<id>", "folder:<id>", "item:<id>"): its
 * files, folders and items, and the files of the small folders shown under their names (`inlineFolder`). "Neu und geändert"
 * leaves these out, so each is listed once, where it lies (Philip, 12.11.: the two new PDFs stood twice; review o4: the new
 * Probe-Zwischentest too).
 */
export function pageEntryKeys(contents: Pick<FolderContents, "folders" | "files" | "items">, folderOf: (id: string) => FolderContents | null): Set<string> {
  const inner = contents.folders.flatMap((folder) => {
    const own = folderOf(folder.id);
    return own && inlineFolder(folder, own) ? own.files : [];
  });
  return new Set([
    ...[...contents.files, ...inner].map((file) => `file:${file.id}`),
    ...contents.folders.map((folder) => `folder:${folder.id}`),
    ...contents.items.map((item) => `item:${item.id}`),
  ]);
}

/**
 * The module's news its Unterlagen don't show as rows (`pageEntryKeys`), for "Neu und geändert": what the Unterlagen list as a
 * row carries its "neu" or "Text geändert" there. Stays: a changed page text of a folder (its row doesn't show it), an edit of
 * more than one place (the row shows the first, this list opens to all) and a new ILIAS object without a link (its row can't
 * be opened, so only here is it seen).
 */
export function newsOffPage<C extends Pick<ChangeEntry, "kind" | "entry" | "units">, F extends { id: string }>(
  changes: readonly C[],
  files: readonly F[],
  keys: ReadonlySet<string>,
): { changes: C[]; files: F[] } {
  const onPage = ({ kind, entry, units }: C) =>
    kind !== "page" &&
    entry !== null &&
    keys.has(`${entry.kind}:${entry.row.id}`) &&
    !(kind === "description" && units.length > 1) &&
    !(entry.kind === "item" && !entry.row.iliasUrl);
  return { changes: changes.filter((change) => !onPage(change)), files: files.filter((file) => !keys.has(`file:${file.id}`)) };
}

/**
 * Where a long group breaks into its second column on a wide iPad (`RowGroup split`), in ILIAS's order: from each row's
 * estimated height (`weights`, in rows) the columns as even as they can be, the longer first of equals, so it reads as the list
 * going on. The sessions stand apart as tiles (`SessionTiles`), so no series of them is left to keep together here.
 */
export function columnSplit(weights: readonly number[]): number {
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let split = Math.ceil(weights.length / 2);
  let lowest = Infinity;
  let before = 0;
  for (let at = 1; at < weights.length; at++) {
    before += weights[at - 1] ?? 0;
    const cost = Math.abs(total - 2 * before);
    if (cost <= lowest) {
      lowest = cost;
      split = at;
    }
  }
  return split;
}
