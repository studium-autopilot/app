/**
 * A board: a page of the student's own that their AI assistant describes and the app draws (Philip, 29.12.). It is data only. The
 * assistant names what is recorded (`logs`) and how it is shown (`blocks`); the app holds the entries, works out every figure
 * from them and draws it with its own components, so a board stays right offline and without the assistant.
 */
import type { IsoDate } from "../time/isoDate";

export const BOARD_SYMBOLS = [
  "list",
  "book",
  "pencil",
  "chart",
  "clock",
  "run",
  "heart",
  "star",
  "flag",
  "food",
] as const;
export type BoardSymbol = (typeof BOARD_SYMBOLS)[number];

/** The page's colour, in the order of the app's module colours. No amber or red: those say that something is due or wrong. */
export const BOARD_COLOURS = ["blue", "teal", "violet", "sky", "green", "pink"] as const;
export type BoardColour = (typeof BOARD_COLOURS)[number];

export const FIELD_KINDS = ["number", "choice", "text"] as const;
export type FieldKind = (typeof FIELD_KINDS)[number];

/** One thing an entry records. */
export interface BoardField {
  id: string;
  label: string;
  kind: FieldKind;
  /** A number's unit ("kg"). */
  unit?: string;
  /** What − and + change a number by; 1 without one. */
  step?: number;
  /** A choice's options, as the student reads them. */
  options?: readonly string[];
}

/** What the student records again and again: a set, a writing session, a book. */
export interface BoardLog {
  id: string;
  title: string;
  fields: readonly BoardField[];
}

/** `count` counts entries and `days` the days with one; the others need a number field. */
export const FOLDS = ["count", "days", "sum", "max", "avg", "last"] as const;
export type Fold = (typeof FOLDS)[number];

export const SPANS = ["today", "week", "month", "all"] as const;
export type Span = (typeof SPANS)[number];

/** One number worked out from a log's entries. */
export interface BoardFigure {
  label: string;
  log: string;
  fold: Fold;
  field?: string;
  /** Only the entries of this span, up to today; `all` without one. */
  over?: Span;
  /** Only the entries where this choice field has this option. */
  where?: { field: string; is: string };
  /** Reaching it is the aim (words written), or staying under it is (money spent): never both. */
  goal?: number;
  limit?: number;
}

export const BUCKETS = ["day", "week", "month"] as const;
export type Bucket = (typeof BUCKETS)[number];

export interface FiguresBlock {
  kind: "figures";
  items: readonly BoardFigure[];
}

export interface ChartBlock {
  kind: "chart";
  title: string;
  log: string;
  fold: Fold;
  field?: string;
  shape: "line" | "bars";
  by: Bucket;
  /** A choice field: the chart shows one option at a time and the student picks which. */
  split?: string;
}

/** A square per day, darker the more was recorded. */
export interface DaysBlock {
  kind: "days";
  title: string;
  log: string;
}

/** The form for a new entry, with the latest ones under it. */
export interface LogBlock {
  kind: "log";
  log: string;
}

export const REPEATS = ["never", "daily", "weekly"] as const;
export type Repeat = (typeof REPEATS)[number];

export interface ChecklistBlock {
  kind: "checklist";
  id: string;
  title: string;
  /** When the ticks start over. */
  repeat: Repeat;
  items: readonly { id: string; text: string }[];
}

export interface TextBlock {
  kind: "text";
  text: string;
}

export type BoardBlock = FiguresBlock | ChartBlock | DaysBlock | LogBlock | ChecklistBlock | TextBlock;
export const BLOCK_KINDS = ["figures", "chart", "days", "log", "checklist", "text"] as const;

export interface Board {
  id: string;
  title: string;
  symbol: BoardSymbol;
  color: BoardColour;
  /** The one figure that stands for the board: large atop its page, and on Heute. */
  headline?: BoardFigure;
  logs: readonly BoardLog[];
  blocks: readonly BoardBlock[];
}

/** What the student (or their assistant for them) recorded: a log's entry, or a checklist's tick (`tickId`). */
export interface BoardEntry {
  id: string;
  /** The log's id, or the checklist's. */
  log: string;
  date: IsoDate;
  values: Readonly<Record<string, number | string>>;
}

/** Pages an assistant may keep at once, and the JSON of one layout: what the snapshot has room for beside the studies. */
export const MAX_BOARDS = 12;
export const MAX_BOARD_BYTES = 8_000;

export const BOARD_CAPS = {
  logs: 4,
  fields: 6,
  options: 12,
  blocks: 10,
  figures: 4,
  items: 30,
  title: 40,
  label: 40,
  unit: 8,
  text: 400,
  value: 80,
} as const;
