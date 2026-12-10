import type { IsoDate } from "@studium-autopilot/core";
import type { ChangeEntry, ChangeInfo, FileRow, FolderContents, FolderRow, ItemEntry, SessionInfo } from "../../state/documents";
import { count, dateRange, fileSize, joinParts, keepParts, pastDate, shortDate, timeRange } from "../../ui/format";
import { itemTypeLabel, itemTypePlural, type Tone } from "../../ui/labels";
import { iliasDates } from "./iliasDates";

export function folderTitle(folder: FolderRow): string {
  return folder.moduleCode && !folder.title.startsWith(folder.moduleCode) ? `${folder.moduleCode} ${folder.title}` : folder.title;
}

/** A module folder's name without the code its tag shows: "Mathematische Methoden der Wirtschaftswissenschaft". */
export function moduleFolderName(folder: FolderRow): string {
  const code = folder.moduleCode;
  if (!code || !folder.title.startsWith(code)) return folder.title;
  return folder.title.slice(code.length).replace(/^[\s:·–-]+/u, "") || folder.title;
}

/**
 * "Sitzung 1 · Vektoren und Matrizen" from the topic "Sitzung 1: Vektoren und Matrizen"; the day when the teacher wrote none. The
 * "·" is held to the words on both sides and "Sitzung 5" together, so a wrapped title never ends in "Sitzung 5 ·" (review s1) or
 * "Sitzung" (review o1).
 */
export function sessionTitle(session: SessionInfo, today: IsoDate): string {
  const { head, topic } = sessionTopic(session);
  if (!topic) return `Sitzung am ${shortDate(session.date, today)}`;
  // eslint-disable-next-line studium/meta-line -- a title holds its "·" to the words on both sides, which joinParts doesn't (review s1)
  return head ? `${head.replace(/ /g, "\u00a0")}\u00a0·\u00a0${topic}` : topic;
}

/**
 * A session's title at the largest text sizes, where "Sitzung 6 · Optimierung" as one unit is longer than a phone's line and
 * broke inside the word (fit sweep, round 3): it may break after its "·".
 */
export function looseTitle(title: string): string {
  return title.replace(/(·)\u00a0/, "$1 ");
}

/**
 * A session's own page names its topic in the title and its number in the line under it ("Sitzung 5", `folderContext`): a phone's
 * title beside the actions broke "Sitzung 5 · Ableitungen" after the "·" and took three lines (review o2).
 */
export function sessionPageTitle(session: SessionInfo, today: IsoDate): string {
  return sessionTopic(session).topic || `Sitzung am ${shortDate(session.date, today)}`;
}

/** A session's number, as its topic leads with it ("6" from "Sitzung 6: Optimierung …"); null for a topic without one. */
export function sessionNumber(session: SessionInfo): string | null {
  const { head } = sessionTopic(session);
  return head ? (/(\d+)$/u.exec(head)?.[1] ?? null) : null;
}

/**
 * What "Weiteres" holds, as its row's meta line: each kind of place by its count or its kind ("5 Gruppen", "Forum"), then
 * "1 leerer Ordner" ("1 Ordner ohne Unterlagen" where one holds a line of text, `emptyFoldersName`) and "1 Datei nicht mehr in
 * ILIAS".
 */
export function rareSummary(rare: { places: readonly { type: string; items: readonly unknown[] }[]; empty: readonly { empty: boolean }[]; removed: readonly unknown[] }): string {
  return joinParts(
    ...rare.places.map((group) => (group.items.length === 1 ? itemTypeLabel(group.type) : `${group.items.length} ${itemTypePlural(group.type)}`)),
    rare.empty.length ? count(rare.empty.length, ...emptyFoldersName(rare.empty)) : null,
    rare.removed.length ? count(rare.removed.length, "Datei nicht mehr in ILIAS", "Dateien nicht mehr in ILIAS") : null,
  );
}

/** What the folders behind "Weiteres" are called, one and several: "leer" only when ILIAS shows nothing at all in each. */
function emptyFoldersName(folders: readonly { empty: boolean }[]): [string, string] {
  return folders.every((folder) => folder.empty) ? ["leerer Ordner", "leere Ordner"] : ["Ordner ohne Unterlagen", "Ordner ohne Unterlagen"];
}

/** "Sitzung 5" and "Ableitungen und Elastizitäten" from the topic "Sitzung 5: Ableitungen und Elastizitäten"; a topic without a number has no head. */
function sessionTopic(session: SessionInfo): { head: string | null; topic: string } {
  const topic = session.topic.trim();
  const match = /^([^:]{1,40}?\d+)\s*:\s+(.+)$/u.exec(topic);
  return match ? { head: match[1]!, topic: match[2]! } : { head: null, topic };
}

/** "Mo 12.10. · 10:15–11:45"; over several days "12.–14.10. · 09:00–17:00". */
export function sessionWhen(session: SessionInfo, today: IsoDate): string {
  const days = session.endDate && session.endDate !== session.date ? dateRange(session.date, session.endDate, today) : shortDate(session.date, today);
  const hours = session.startMinute !== null ? timeRange(session.startMinute, session.endMinute ?? undefined) : "";
  return joinParts(days, hours);
}

/** A folder row's title and meta line: a session folder by its topic over its day and time, as the timetable names it. */
export function folderLine(folder: FolderRow, today: IsoDate): { title: string; meta: string } {
  if (!folder.session) return { title: folder.title, meta: folderMeta(folder) };
  return { title: sessionTitle(folder.session, today), meta: joinParts(sessionWhen(folder.session, today), folderMeta(folder)) };
}

/**
 * "12 Unterlagen"; "leer" for a folder ILIAS showed with nothing inside; the unreadable note for one it showed unexpectedly. A
 * folder the sync hasn't read yet, or with one below it, says so: "keine Unterlagen" there was untrue (S110, 12.11.).
 */
export function folderMeta(folder: FolderRow): string {
  if (folder.unreadable) return "ILIAS zeigt diesen Ordner anders als erwartet";
  if (folder.empty) return "leer";
  const files = folder.fileCount ? count(folder.fileCount, "Unterlage", "Unterlagen") : null;
  if (folder.pending) return files ? joinParts(files, NOT_ALL_READ) : "noch nicht abgerufen";
  return files ?? "keine Unterlagen";
}

/** After the count of a folder or module that holds folders the sync hasn't read yet. */
export const NOT_ALL_READ = "noch nicht alles abgerufen";

/**
 * The one place that says what is new in a folder, in `info`, the meta line only counts: new files and other new things in it
 * ("3 neu"), new versions, the folder itself when it is new, and a second pill when a text in it was edited.
 */
export function folderPills(folder: FolderRow): { label: string; tone: Tone }[] {
  const fresh = folder.newCount + folder.newItemCount;
  const label = joinParts(
    fresh ? `${fresh} neu` : folder.change?.kind === "new" ? "neu" : null,
    folder.newVersionCount ? count(folder.newVersionCount, "neue Fassung", "neue Fassungen") : null,
  );
  const pills: { label: string; tone: Tone }[] = label ? [{ label, tone: "info" }] : [];
  if (folder.textChangeCount || folder.change?.kind === "description") pills.push({ label: "Text geändert", tone: "info" });
  return pills;
}

/** A row's own news: "neu", or "Text geändert" for an edited description (the edit shows under the row). */
export function changePills(change: ChangeInfo | null): { label: string; tone: Tone }[] {
  return change ? [{ label: change.kind === "new" ? "neu" : "Text geändert", tone: "info" }] : [];
}

/** A folder's files as the parts of its bar: new ones, new versions (an opened file whose file changed), the rest. */
export function folderAmount(folder: Pick<FolderRow, "fileCount" | "newCount" | "newVersionCount">): { fresh: number; versions: number; rest: number } {
  const fresh = Math.min(folder.newCount, folder.fileCount);
  const versions = Math.min(folder.newVersionCount, folder.fileCount - fresh);
  return { fresh, versions, rest: folder.fileCount - fresh - versions };
}

/**
 * Studium's "Weitere Kurse und Gruppen in ILIAS": the top folders no module of the list stands for (none matched, or one the
 * track doesn't plan), those with documents or news first, then the ones without (a tutorial group with nothing but a forum).
 */
export function otherIliasCourses(modules: readonly FolderRow[], listed: ReadonlySet<string>): FolderRow[] {
  const others = modules.filter((folder) => !folder.moduleCode || !listed.has(folder.moduleCode));
  const quiet = (folder: FolderRow) => folder.fileCount === 0 && !folderPills(folder).length;
  return [...others.filter((folder) => !quiet(folder)), ...others.filter(quiet)];
}

/** New files by the module or course they are in: the one with the newest file first, each newest first, as the list comes. */
export function filesByTopFolder(files: readonly FileRow[]): { topFolderId: string; files: FileRow[] }[] {
  const groups = new Map<string, FileRow[]>();
  for (const file of files) {
    const group = groups.get(file.topFolderId);
    if (group) group.push(file);
    else groups.set(file.topFolderId, [file]);
  }
  return [...groups].map(([topFolderId, inside]) => ({ topFolderId, files: inside }));
}

/** "58 neu · 3 neue Fassungen · 5 Module": the new files' line above their groups. */
export function newFilesLine(files: readonly Pick<FileRow, "newVersion" | "topFolderId">[]): string {
  const versions = files.filter((file) => file.newVersion).length;
  const fresh = files.length - versions;
  const places = new Set(files.map((file) => file.topFolderId)).size;
  return joinParts(fresh ? `${fresh} neu` : null, versions ? count(versions, "neue Fassung", "neue Fassungen") : null, places > 1 ? count(places, "Kurs", "Kurse") : null);
}

/**
 * An item's second line: what it is in ILIAS, then its properties as ILIAS writes them ("Forum · Beiträge (Ungelesen): 4 (1)"),
 * their dates the app's way (`iliasDates`: "Übung · Abgabetermin: Mi 02.12., 12:00"); without its kind under a label that names it.
 */
export function itemMeta(item: Pick<ItemEntry, "type" | "properties">, today: IsoDate, kind = true): string {
  return joinParts(kind ? itemTypeLabel(item.type) : null, ...item.properties.map((property) => iliasDates(property, today)));
}

/** ILIAS's size ("2.12 KB"), date ("13. Okt 2026, 09:05", "Gestern, 11:47") and "Neu": the row already says these. */
const SIZE = /^\d+(?:[.,]\d+)?\s?(?:Bytes?|KB|MB|GB)$/i;
const DATE = /^(?:Heute|Gestern|Morgen|\d{1,2}\.\s?\p{L}{3,4}\.?\s?\d{4})(?:,\s?\d{1,2}:\d{2})?$/u;

/** ILIAS's page count of a file ("Anzahl Seiten: 4"). */
const PAGES = /^Anzahl Seiten:\s*(\d+)$/i;

/** "4 Seiten", from ILIAS's properties; null where it gives none. */
function filePages(file: Pick<FileRow, "properties">): string | null {
  for (const property of file.properties) {
    const pages = PAGES.exec(property)?.[1];
    if (pages) return keepParts(count(Number(pages), "Seite", "Seiten"));
  }
  return null;
}

/**
 * A file's meta line after its states: the pages a search found ("S. 12, 15"), the date, the type where the row's symbol doesn't
 * say it (anything but a PDF), "nicht geladen". Its size and page count are `fileDetails`, a long press away (module page
 * declutter, 30.11.: "Mi 07.10. · PDF · 164 Seiten · 10 MB" on eighty rows was what nobody picks a file by, and made rows wrap).
 */
export function fileMeta(file: Pick<FileRow, "modifiedOn" | "extension" | "state">, today: IsoDate, found: string | null = null): string {
  return joinParts(
    found,
    file.modifiedOn ? pastDate(file.modifiedOn, today) : null,
    file.extension && file.extension.toLowerCase() !== "pdf" ? file.extension.toUpperCase() : null,
    file.state === "remote" ? "nicht geladen" : null,
  );
}

/** What a file is, for its long-press sheet: "PDF · 4 Seiten · 3 KB". */
export function fileDetails(file: Pick<FileRow, "extension" | "sizeBytes" | "properties">): string {
  return joinParts(file.extension ? file.extension.toUpperCase() : null, filePages(file), file.sizeBytes !== null ? fileSize(file.sizeBytes) : null);
}

/** ILIAS's labels the app says its own way (review s1: "Anzahl Seiten: 4 · Version: 2" read as a data dump). */
function ownWords(property: string): string {
  const version = /^Version:\s*(\d+)$/i.exec(property);
  if (version?.[1]) return `Fassung\u00a0${version[1]}`;
  return property;
}

/**
 * What ILIAS writes under a file besides what the row already shows (type, size, date, pages, "neu"): the description, then the
 * other properties in the app's words ("Fassung 2"; others as ILIAS writes them). ILIAS's relative dates ("Gestern") would go
 * stale on the device anyway.
 */
export function fileNote(file: Pick<FileRow, "description" | "properties" | "extension">): string | null {
  const ext = file.extension.toLowerCase();
  const own = file.properties.filter((p) => p.toLowerCase() !== ext && !SIZE.test(p) && !DATE.test(p) && !PAGES.test(p) && p.toLowerCase() !== "neu").map(ownWords);
  return joinParts(file.description, ...own) || null;
}

export type FolderEntry = { kind: "folder"; id: string } | { kind: "file"; id: string } | { kind: "item"; id: string };

/**
 * The folder's entries in ILIAS order, then anything the order misses, so a folder, file or item is never dropped because the
 * order and the lists disagree.
 */
export function entriesInOrder(contents: Pick<FolderContents, "order" | "folders" | "files" | "items">): FolderEntry[] {
  const seen = new Set(contents.order.map((entry) => `${entry.kind}:${entry.id}`));
  const known = new Set([...contents.folders.map((f) => `folder:${f.id}`), ...contents.files.map((f) => `file:${f.id}`), ...contents.items.map((i) => `item:${i.id}`)]);
  const ordered = contents.order.filter((entry) => known.has(`${entry.kind}:${entry.id}`));
  const rest: FolderEntry[] = [
    ...contents.folders.filter((f) => !seen.has(`folder:${f.id}`)).map((f) => ({ kind: "folder" as const, id: f.id })),
    ...contents.files.filter((f) => !seen.has(`file:${f.id}`)).map((f) => ({ kind: "file" as const, id: f.id })),
    ...contents.items.filter((i) => !seen.has(`item:${i.id}`)).map((i) => ({ kind: "item" as const, id: i.id })),
  ];
  return [...ordered, ...rest];
}

/** A document's kind as an SF Symbol before its row (review s1: lists of only titles read as a data dump); a plain page else. */
export function fileSymbol(extension: string): "doc.text" | "rectangle.on.rectangle" | "tablecells" | "doc.richtext" | "play.rectangle" | "photo" | "archivebox" | "doc" {
  const ext = extension.toLowerCase();
  if (ext === "pdf") return "doc.text";
  if (["ppt", "pptx", "key", "odp"].includes(ext)) return "rectangle.on.rectangle";
  if (["xls", "xlsx", "csv", "numbers", "ods"].includes(ext)) return "tablecells";
  if (["doc", "docx", "pages", "odt", "rtf", "txt", "md"].includes(ext)) return "doc.richtext";
  if (["mp4", "mov", "m4v", "mp3", "m4a", "wav"].includes(ext)) return "play.rectangle";
  if (["png", "jpg", "jpeg", "gif", "heic", "svg"].includes(ext)) return "photo";
  if (["zip", "rar", "7z", "tar", "gz"].includes(ext)) return "archivebox";
  return "doc";
}

type ItemSymbol =
  | "bubble.left.and.bubble.right"
  | "checklist"
  | "square.and.pencil"
  | "link"
  | "play.rectangle"
  | "person.2"
  | "book"
  | "book.closed"
  | "list.bullet"
  | "chart.bar"
  | "calendar"
  | "bubble.left"
  | "square.grid.2x2";

const ITEM_SYMBOL = new Map<string, ItemSymbol>([
  ["frm", "bubble.left.and.bubble.right"],
  ["chtr", "bubble.left"],
  ["tst", "checklist"],
  ["exc", "square.and.pencil"],
  ["webr", "link"],
  ["xvid", "play.rectangle"],
  ["mob", "play.rectangle"],
  ["grp", "person.2"],
  ["wiki", "book"],
  ["lm", "book.closed"],
  ["htlm", "book.closed"],
  ["sahs", "book.closed"],
  ["svy", "list.bullet"],
  ["poll", "chart.bar"],
  ["book", "calendar"],
]);

/** An ILIAS object's kind as an SF Symbol before its row, as a file has its type's (`fileSymbol`); a plain grid else. */
export function itemSymbol(type: string): ItemSymbol {
  return ITEM_SYMBOL.get(type) ?? "square.grid.2x2";
}

/**
 * The lead of a row in "Neu und geändert", so every row there has one (review o3: only a file's had, one row of three): the
 * Kursseite as a page of text, a folder, a file by its type, an ILIAS object by its kind.
 */
export function changeSymbol(entry: ChangeEntry["entry"]): ItemSymbol | ReturnType<typeof fileSymbol> | "text.alignleft" | "folder" {
  if (!entry) return "text.alignleft";
  if (entry.kind === "folder") return "folder";
  if (entry.kind === "file") return fileSymbol(entry.row.extension);
  return itemSymbol(entry.row.type);
}

/** Whose a subfolder is: its module (from the folder or its top folder `module:<code>`), else its course's name; a session's number and day. */
export function folderContext(
  contents: Pick<FolderContents, "folder" | "ancestors">,
  today: IsoDate,
): { moduleCode: string | null; course: string | null; session: string | null; when: string | null } {
  const top = contents.ancestors[0] ?? null;
  const moduleCode = contents.folder.moduleCode ?? (top?.id.startsWith("module:") ? top.id.slice("module:".length) : null);
  const session = contents.folder.session;
  return {
    moduleCode,
    course: moduleCode ? null : (top?.title ?? null),
    session: session ? sessionTopic(session).head : null,
    when: session ? sessionWhen(session, today) : null,
  };
}
