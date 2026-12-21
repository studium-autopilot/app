/**
 * A folder's sessions (the ILIAS sessions of a course, "Sitzung 1 · Vektoren" on Mo 12.10.) for their tiles (`SessionTiles`):
 * which have files, where something is new, which passed without any, which are still to come, and this week's. Read from the
 * folder rows alone. Also the session folder a timetable session stands for (`sessionFolderAt`).
 */
import { addDays, planWeek, type IsoDate } from "@studium-autopilot/core";
import type { FolderRow } from "../../state/documents";

/**
 * With files; with a new file or version among them; passed without files; still to come without files, or not read yet (its
 * files come with the next refresh: never "ohne Unterlagen").
 */
export type SessionState = "files" | "new" | "empty" | "coming";

export interface SessionCell {
  folder: FolderRow;
  date: IsoDate;
  state: SessionState;
  /** In the plan week (on Saturday and Sunday already the coming one), its tile framed. */
  now: boolean;
}

/** A folder's sessions in date order, each with its state and whether it is in the plan week; [] without sessions. */
export function sessionCells(folders: readonly FolderRow[], today: IsoDate): SessionCell[] {
  const plan = planWeek(today);
  const sunday = addDays(plan.monday, 6);
  return folders
    .flatMap((folder) => (folder.session ? [{ folder, session: folder.session }] : []))
    .sort((a, b) =>
      a.session.date < b.session.date
        ? -1
        : a.session.date > b.session.date
          ? 1
          : (a.session.startMinute ?? -1) - (b.session.startMinute ?? -1),
    )
    .map(({ folder, session }): SessionCell => {
      const last = session.endDate ?? session.date;
      const state: SessionState =
        folder.fileCount > 0
          ? folder.newCount + folder.newVersionCount > 0
            ? "new"
            : "files"
          : last >= today || folder.pending
            ? "coming"
            : "empty";
      return { folder, date: session.date, state, now: session.date <= sunday && last >= plan.monday };
    });
}

/** Up to this many sessions are rows of the folder's list; more stand behind "Alle 14 Sitzungen". */
const SESSION_ROWS = 2;

const hasNews = (cell: SessionCell) => cell.state === "new" || cell.folder.change !== null;

export interface SessionShelf {
  /** The sessions that are rows of the folder's list. */
  rows: SessionCell[];
  /** How many "Alle 14 Sitzungen" counts, the row that opens them all; null when every session is a row. */
  all: number | null;
  /** Something is new in a session only that row leads to. */
  news: boolean;
}

/**
 * The sessions in a folder's list (Philip, 30.11.: "screen gets absurdly long"; a semester has fourteen): one row for the
 * session whose Unterlagen a student opens now, the latest with any up to the plan week, and "Alle 14 Sitzungen" for the page
 * of them all. A row of tiles and that row under a label of their own took a third of a phone's screen before the first folder
 * (module page declutter, round 3). A course of one or two sessions lists them and needs no page.
 */
export function sessionShelf(cells: readonly SessionCell[], today: IsoDate): SessionShelf {
  if (cells.length <= SESSION_ROWS) return { rows: [...cells], all: null, news: false };
  const sunday = addDays(planWeek(today).monday, 6);
  const latest = cells.filter((cell) => cell.date <= sunday && (cell.state === "files" || cell.state === "new")).at(-1);
  const rows = latest ? [latest] : [];
  return { rows, all: cells.length, news: cells.some((cell) => !rows.includes(cell) && hasNews(cell)) };
}

/** How far apart a timetable session and an ILIAS session may start and still be one: ILIAS often has 10:15 for 10:00 c.t. */
const SAME_SESSION_MINUTES = 30;

/**
 * The session folder a timetable session on `date` at `startMinute` stands for (the lead card's way into its Unterlagen): the
 * one on that day whose start is nearest, within half an hour; one without a time only when it is the day's only session
 * folder. Null when none fits, or two fit equally well.
 */
export function sessionFolderAt(folders: readonly FolderRow[], date: IsoDate, startMinute: number): FolderRow | null {
  const onDay = folders.filter(
    (folder) =>
      folder.session && folder.session.date <= date && (folder.session.endDate ?? folder.session.date) >= date,
  );
  if (onDay.length === 1 && onDay[0]?.session?.startMinute === null) return onDay[0] ?? null;
  const near = onDay
    .flatMap((folder) => {
      const start = folder.session?.startMinute ?? null;
      return start === null ? [] : [{ folder, off: Math.abs(start - startMinute) }];
    })
    .filter(({ off }) => off <= SAME_SESSION_MINUTES)
    .sort((a, b) => a.off - b.off);
  const [best, second] = near;
  return best && (!second || second.off > best.off) ? best.folder : null;
}
