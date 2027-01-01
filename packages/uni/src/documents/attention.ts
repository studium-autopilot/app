/**
 * What the student looks at or needs next, which a sync reads before the rest: the folders they opened, and the folders that keep
 * getting files in the modules they have a class in today. It only orders and dates listings the sync may make anyway, each still
 * through the throttle, and never keeps the rest from being read (`crawlOrder.ts`).
 */
import type { ModuleCode } from "@studium-autopilot/core";
import { isVisitable } from "./reconcile";
import { DAY_MS } from "./schedule";
import { isGone, type DocumentTree } from "./tree";
import type { ContainerRow } from "./types";

export interface Attention {
  /**
   * The folders the student opened, as the screens name them (`module:<code>`, `course:<ref id>` or a container id). A sync that
   * runs reads them next, also when they were opened after it began, and takes each out once there is nothing to read in it.
   */
  opened: Set<string>;
  /** Modules with a class today. */
  today: ReadonlySet<ModuleCode>;
}

/** An opened folder read less than this ago is as good as current. */
const OPENED_FRESH_MS = 2 * 60_000;
/** Slides come right before a class or right after it: these folders are read with every refresh, not once an hour. */
const TODAY_EVERY_MS = 10 * 60_000;
const TODAY_AT_MOST = 8;
/** A folder that changed within this gets its next file sooner than one that never did. */
const LIVELY_MS = 14 * DAY_MS;

export const isLively = (row: ContainerRow, now: number): boolean =>
  row.changedAt !== null && now - row.changedAt < LIVELY_MS && row.failures === 0;

/** The containers a screen's folder shows the content of. */
function containersOf(tree: DocumentTree, node: string): ContainerRow[] {
  const [kind, key] = node.split(":");
  const ids =
    kind === "module"
      ? [...tree.courses.values()].filter((course) => course.moduleCode === key).map((course) => course.refId)
      : [kind === "course" && key ? key : node];
  return ids.flatMap((id) => tree.containers.get(id) ?? []);
}

/** The next opened folder to read; one that has just been read, fails or is gone is done with. */
export function nextOpened(
  tree: DocumentTree,
  opened: Set<string>,
  visited: ReadonlySet<string>,
  now: number,
): ContainerRow | null {
  for (const node of opened) {
    const row = containersOf(tree, node).find(
      (one) =>
        !visited.has(one.id) &&
        isVisitable(one) &&
        !isGone(tree, one.id) &&
        (one.failures === 0 || one.nextVisitAt <= now) &&
        (one.listedAt === null || now - one.listedAt >= OPENED_FRESH_MS),
    );
    if (row) return row;
    opened.delete(node);
  }
  return null;
}

/** When each lively folder of today's modules is due, the latest changed first and at most `TODAY_AT_MOST`. */
export function dueForToday(
  tree: DocumentTree,
  today: ReadonlySet<ModuleCode>,
  now: number,
): ReadonlyMap<string, number> {
  if (!today.size) return new Map();
  const rows = [...tree.containers.values()].filter((row) => {
    const code = tree.courses.get(row.courseId)?.moduleCode;
    if (!code || !today.has(code) || !isLively(row, now)) return false;
    // A removed folder keeps its last change: it must not take the place of one that can be read.
    return isVisitable(row) && !isGone(tree, row.id);
  });
  rows.sort((a, b) => (b.changedAt ?? 0) - (a.changedAt ?? 0));
  return new Map(rows.slice(0, TODAY_AT_MOST).map((row) => [row.id, (row.listedAt ?? 0) + TODAY_EVERY_MS]));
}
