/**
 * The one rule for "the same course at the same time", shared by the timetable merge and the matching of a student's group.
 * Start and end may each differ by up to 15 minutes. A slot given with nominal times and `ct` also matches its real times
 * (start + 15, end − 15), so "10–12 c.t." meets "10:15–11:45" and "10:00–12:00" alike, and never a course two hours later.
 */
import type { CourseKind, CourseSeries } from "../events/types";
import { titleKey } from "../text";

export const SLOT_TOLERANCE_MINUTES = 15;
const CT_MINUTES = 15;

export interface Slot {
  startMinute: number;
  /** Unknown ends (a group title without one) don't count against a match. */
  endMinute?: number;
  /** The times are nominal and the course starts c.t. */
  ct?: boolean;
}

/** Sum of the start and end differences when the slots match, else null. Smaller is a better match. */
export function slotDistance(a: Slot, b: Slot): number | null {
  const start = closest(startsOf(a), startsOf(b));
  if (start > SLOT_TOLERANCE_MINUTES) return null;
  const endsA = endsOf(a);
  const endsB = endsOf(b);
  const end = endsA.length && endsB.length ? closest(endsA, endsB) : 0;
  return end > SLOT_TOLERANCE_MINUTES ? null : start + end;
}

export function sameSlot(a: Slot, b: Slot): boolean {
  return slotDistance(a, b) !== null;
}

/** Exercise and tutorial are the same kind of course (universities name them either way); "other" fits anything. */
export function compatibleKinds(a: CourseKind, b: CourseKind): boolean {
  if (a === b || a === "other" || b === "other") return true;
  return isGroupKind(a) && isGroupKind(b);
}

export function isGroupKind(kind: CourseKind): boolean {
  return kind === "exercise" || kind === "tutorial";
}

/** Same module (or, without codes, the same title) and a compatible kind. */
export function sameCourse(a: CourseSeries, b: CourseSeries): boolean {
  const sameModule =
    a.moduleCode !== undefined && b.moduleCode !== undefined
      ? a.moduleCode === b.moduleCode
      : titleKey(a.title) === titleKey(b.title);
  return sameModule && compatibleKinds(a.kind, b.kind);
}

function startsOf(slot: Slot): number[] {
  return slot.ct ? [slot.startMinute, slot.startMinute + CT_MINUTES] : [slot.startMinute];
}

function endsOf(slot: Slot): number[] {
  if (slot.endMinute === undefined) return [];
  return slot.ct ? [slot.endMinute, slot.endMinute - CT_MINUTES] : [slot.endMinute];
}

function closest(as: number[], bs: number[]): number {
  let best = Infinity;
  for (const a of as) for (const b of bs) best = Math.min(best, Math.abs(a - b));
  return best;
}
