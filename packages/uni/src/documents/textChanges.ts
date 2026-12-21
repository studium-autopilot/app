/**
 * What the student hasn't seen on ILIAS besides files: an edited page text (a cancelled session, a new room, new exam rules), an
 * edited description, and objects new in a folder that was known already (a new test, link, forum, video, folder). Philip,
 * 11.11.: "a change in the text that's important shouldn't go unnoticed because all long text just got folded in."
 *
 * A change keeps what the student last saw as `before`, so several edits read as one change against that, and an edit undone
 * before the student looked clears it. It stays until marked seen (`markChangesSeen`).
 *
 * Nothing counts as a change in a container's first listing, in a course's first sync, or in the first listing after one under a
 * version older than `CHANGES_COMPARABLE_SINCE` (`ContainerRow.listingVersion`): those set the baseline, so neither a new course
 * nor an updated reader that reads text differently reports every page as changed. Text from before 11/2026 is such a baseline too.
 */
import type { PageBlock } from "../ilias/coursePage";
import type { DocumentStore } from "./store";
import { diffPages, diffText, samePage, type UnitChange } from "./textDiff";
import type { DocumentTree } from "./tree";
import type { ChangeKind, ChangeRow, ContainerRow } from "./types";

/** Where a listing records changes; null while it only sets the baseline. */
export interface ChangeNote {
  store: DocumentStore;
  now: number;
}

export const changeId = (kind: ChangeKind, objectId: string) => `${kind}:${objectId}`;

/**
 * A listing of this container records changes: it was listed before under a version that reads text and items as this one does
 * (`comparableSince` or later), in a course synced once.
 */
export function watchesChanges(
  tree: DocumentTree,
  container: Pick<ContainerRow, "courseId" | "listedAt" | "listingVersion">,
  comparableSince: number,
): boolean {
  return (
    container.listedAt !== null &&
    container.listingVersion >= comparableSince &&
    (tree.courses.get(container.courseId)?.completeAt ?? null) !== null
  );
}

function sameText(a: readonly PageBlock[] | string, b: readonly PageBlock[] | string): boolean {
  if (typeof a === "string" || typeof b === "string") {
    return (
      typeof a === "string" && typeof b === "string" && a.replace(/\s+/g, " ").trim() === b.replace(/\s+/g, " ").trim()
    );
  }
  return samePage(a, b);
}

/** An object appeared in a known folder. */
export async function noteNew(note: ChangeNote | null, objectId: string, courseId: string): Promise<void> {
  if (!note) return;
  await note.store.putChange({
    id: changeId("new", objectId),
    kind: "new",
    objectId,
    courseId,
    before: null,
    at: note.now,
  });
}

/** A page or description as stored before this listing (`stored`) and as listed now (`next`). */
export async function noteText(
  note: ChangeNote | null,
  kind: "page" | "description",
  objectId: string,
  courseId: string,
  stored: PageBlock[] | string,
  next: PageBlock[] | string,
): Promise<void> {
  if (!note || sameText(stored, next)) return;
  const id = changeId(kind, objectId);
  const open = await note.store.change(id);
  const before = open?.before ?? stored;
  if (sameText(before, next)) {
    if (open) await note.store.deleteChange(id);
    return;
  }
  const row: ChangeRow = { id, kind, objectId, courseId, before, at: note.now };
  await note.store.putChange(row);
}

/** The student saw these changes (expanded or opened them). Returns how many were open. */
export async function markChangesSeen(store: DocumentStore, ids: readonly string[]): Promise<number> {
  let marked = 0;
  for (const id of new Set(ids)) {
    if (!(await store.change(id))) continue;
    await store.deleteChange(id);
    marked++;
  }
  return marked;
}

/** An open change as the screens show it: what kind, since when, and for a page or description what differs. */
export interface ChangeMark {
  /** For `markChangesSeen`. */
  id: string;
  kind: ChangeKind;
  at: number;
  /** The units that differ for a page, the description's words as one paragraph; [] for a new object. */
  units: UnitChange[];
}

/** `current`: the page or description as stored now. */
export function changeMark(row: ChangeRow, current: readonly PageBlock[] | string): ChangeMark {
  const { before } = row;
  let units: UnitChange[] = [];
  if (typeof before === "string" && typeof current === "string") {
    units = [{ change: "changed", kind: "paragraph", section: 0, head: [], parts: [diffText(before, current)] }];
  } else if (Array.isArray(before) && typeof current !== "string") {
    units = diffPages(before, current);
  }
  return { id: row.id, kind: row.kind, at: row.at, units };
}

/** The change a row shows: new before an edited description. */
export function rowChange(
  changes: ReadonlyMap<string, ChangeRow>,
  objectId: string,
  description: string,
): ChangeMark | null {
  const fresh = changes.get(changeId("new", objectId));
  if (fresh) return changeMark(fresh, description);
  const edited = changes.get(changeId("description", objectId));
  return edited ? changeMark(edited, description) : null;
}
