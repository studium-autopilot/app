/**
 * The shapes the central data adds to the shared event types: the groups a student can follow, and literature per module.
 * Timetables (series plus concrete sessions) use the study model's `Timetable`.
 */
import type { ModuleCode } from "../moduleCode";
import type { IsoDate } from "../time/isoDate";

export type SourceGroupKind = "department" | "studentCouncil" | "initiative" | "university" | "foundation";
export type SourceChannelKind = "web" | "instagram" | "newsletter" | "circular";
/** `checked`: every source of the channel was read in the three days before the file's day; `soon`: planned, not read yet. */
export type SourceChannelStatus = "checked" | "soon" | "disturbed";

export interface SourceChannel {
  kind: SourceChannelKind;
  status: SourceChannelStatus;
  /** The day by which every source of the channel was read; missing if one never was. */
  lastRead?: IsoDate;
}

/** One of a group's websites, for the student to open: checked by the export on the day of the file. */
export interface SourceWebsite {
  /** https, on `GROUP_LINK_DOMAINS`. */
  url: string;
  /** What the page is ("Startseite", "Prüfungstermine"); the group's name stands above it. */
  title: string;
}

/** A group a student can follow (`quellen.json`): who organises dates, and which of its channels the university sync reads. */
export interface SourceGroup {
  /** Stable for good: followed groups are stored by it, and events name it in `groupId`. */
  id: string;
  name: string;
  kind: SourceGroupKind;
  /** The department this group belongs to (`fachbereich` in `quellen.json`); absent for university-wide groups (`"alle"`). */
  department?: string;
  /** Empty: nothing of this group is read yet. */
  channels: SourceChannel[];
  /** Missing when the file names none (and in what a reader before the field stored). */
  websites?: SourceWebsite[];
}

/** One work of a module's literature list. */
export interface LiteratureWork {
  /** Unique within the module; reading places refer to it. */
  id: string;
  /** As the course names it: "Lehrbuch", "Zum Vertiefen". */
  role: string;
  /** Authors, title, edition, publisher, year, ISBN. */
  citation: string;
  /** Listed under further literature, not with the main works. */
  further: boolean;
  /** Short name for the reading table; only works with one appear there. */
  column?: string;
  note?: string;
  /** The UB Tübingen catalogue: the record when exactly one held edition fits, else a search. */
  catalogueUrl?: string;
  /** A link without `url` names one of the module's documents, which the student finds in Unterlagen. */
  links: { text: string; url?: string }[];
}

/** The literature list of a module in one semester (`literatur.json`). */
export interface ModuleLiterature {
  moduleCode: ModuleCode;
  semester: string;
  /** Where the list comes from (a slide, the module handbook). */
  source: string;
  note?: string;
  /** What the reading rows are: "Sitzung", "Kapitel"; absent means chapters. */
  readingHeader?: string;
  works: LiteratureWork[];
  /** What to read for each session or chapter, per work with a column. */
  reading: { topic: string; places: { workId: string; text: string }[] }[];
}
