/**
 * The demo student's ILIAS repository as typed data: courses with blocks, folders, groups, content pages, sessions, files and
 * exercises. Pages are rendered from it (`pages.ts`), the server finds objects in it by ref id (`index.ts`) and the calendar
 * feed reads its exercises' deadlines. Ref ids are fixed, except sessions, whose ids derive from their date.
 */
import type { IsoDate, ModuleCode } from "@studium-autopilot/core";
import type { Relative } from "../dates";
import type { DemoFile } from "../documents/files";

export interface FileNode {
  kind: "file";
  ref: number;
  title: string;
  /** What the teacher wrote under the file. */
  description?: string;
  file: DemoFile;
  /** Last change relative to today. */
  modified: Relative;
  /** ILIAS shows "Version: n" from the second version on. */
  version?: number;
}

export interface FolderNode {
  kind: "folder";
  /** `copa` renders as a content page with a file list; its children must be files. */
  type: "fold" | "grp" | "copa";
  ref: number;
  title: string;
  description?: string;
  /** Groups: the student is a member (item menu "Mitgliedschaft beenden") or not ("Beitreten"). */
  member?: boolean;
  /** Content pages: the page-editor text above the file list. */
  text?: string;
  children: TreeNode[];
}

export interface SessionNode {
  kind: "session";
  ref: number;
  date: IsoDate;
  startMinute: number;
  endMinute: number;
  /** The part after the date: "Sitzung 3: Marktgleichgewicht". */
  title: string;
  children: FileNode[];
}

export interface ObjectNode {
  kind: "object";
  type: "exc" | "frm" | "webr";
  ref: number;
  title: string;
  description?: string;
  /** Exercises: the submission deadline relative to today, for the calendar feed. */
  due?: Relative;
}

export type TreeNode = FileNode | FolderNode | SessionNode | ObjectNode;

export interface Block {
  title: string;
  /** Ref id of the object group the block shows; blocks without one are ILIAS's type blocks ("Sitzungen", "Inhalt"). */
  itemGroup?: number;
  /** Row id prefix of type blocks: "sess" for sessions, "_other" for the rest (object groups use their ref id). */
  rows: "sess" | "_other";
  items: TreeNode[];
}

/** A cell of a page-editor table: text, or a link with its text (teachers link recordings and exercise sheets there). */
export type PageCell = string | { text: string; href: string };

export interface CourseNode {
  kind: "course";
  ref: number;
  title: string;
  moduleCode: ModuleCode | null;
  description: string;
  /** Page-editor text at the top of the course page. */
  intro: string;
  /** A week plan below the intro, as many teachers keep it on the course page. */
  weekPlan?: { head: readonly string[]; rows: readonly (readonly PageCell[])[] };
  blocks: Block[];
}

/** Children of any container, in page order. */
export function childrenOf(node: CourseNode | FolderNode | SessionNode): TreeNode[] {
  return node.kind === "course" ? node.blocks.flatMap((block) => block.items) : node.children;
}
