/**
 * "Prüfung verschoben", "Abgabe verschoben": a mandatory date the reminders count to
 * (`remindedDates`) that a refresh moved, or an exam whose room the source set or changed. Before, the reminders moved quietly with
 * the date and nothing said so. Each refresh compares the dates with the marks it stored last (`remindedDates` on this device) and
 * rings what moved in one notification; a change found while notifications can't ring waits, as the marks stay.
 *
 * A date is matched across reads by what stays when it moves, never by its id, which for ILIAS and the central data carries the
 * day: an ILIAS deadline by its exercise, kind and title; an Alma exam by its semester and title; a central date by its title;
 * Alma's window of a course by the course. Own entries never ring (the student moved them). A key two dates share is not compared
 * (an ILIAS read that kept the old deadline beside the new one), and its mark waits for a read where it is one again. Not a move:
 * an estimate the source replaced with the real date, a time the source names for the first time, and anything compared with a
 * mark whose day has passed (last year's exam of the same title).
 */
import { titleKey, type IsoDate } from "@studium-autopilot/core";
import type { RemindedMark } from "../data/deviceRepo";
import type { Reminded } from "./notificationPlan";

export interface DateChange {
  item: Reminded;
  /** The mark of the read before. */
  before: RemindedMark;
  what: "moved" | "room";
  /** For a room: the source had none before (or "Raum folgt"). */
  firstRoom?: boolean;
}

/** The key of an ILIAS deadline (`iliasDeadlineEvents`) or an Alma exam without its day (and time, when two share it). */
const ID_DAY = /\/\d{4}-\d{2}-\d{2}(?:T\d{4})?$/;

export function matchKey(item: Reminded): string | null {
  const { event } = item;
  const sitting = event.resit ? "resit" : "main";
  if (event.source === "own") return null;
  if (event.source === "ilias" || event.source === "alma") return `${item.kind}|${event.id.replace(ID_DAY, "")}`;
  if (event.course)
    return `${item.kind}|course|${event.course.semester}|${event.moduleCode ?? ""}|${event.course.kind}|${event.course.group ?? ""}`;
  return `${item.kind}|${sitting}|central|${titleKey(event.title)}`;
}

const markOf = (key: string, item: Reminded): RemindedMark => ({
  key,
  ...(item.from !== undefined ? { from: item.from } : {}),
  ...(item.until !== undefined ? { until: item.until } : {}),
  ...(item.minute !== undefined ? { minute: item.minute } : {}),
  ...(item.place !== undefined ? { place: item.place } : {}),
  ...(item.event.estimated ? { estimated: true as const } : {}),
});

/** A placeholder for a room not known yet; whole words only ("Brechtbau" is a room). */
const NO_ROOM = /\b(?:folgt|tba|noch offen)\b/i;

/** The last day a mark stands for. */
const lastDayOf = (mark: RemindedMark) => mark.until ?? mark.from;

function moved(old: RemindedMark, item: Reminded): boolean {
  if (old.estimated) return false;
  if (old.from !== item.from || old.until !== item.until) return true;
  return old.minute !== undefined && old.minute !== item.minute;
}

/**
 * The changes between the stored marks (`before`; null the first time, a baseline) and the dates as they stand `today`, and the
 * marks to store: one per key that a single date has, plus the stored mark of a key two dates share now.
 */
export function dateChanges(
  before: readonly RemindedMark[] | null,
  now: readonly Reminded[],
  today: IsoDate,
): { changes: DateChange[]; marks: RemindedMark[] } {
  const byKey = new Map<string, Reminded[]>();
  // The silent half of one submission (`Reminded.twin`) keeps its own mark: a pair that forms is no move of either, and once the
  // pair parts, a move of the half that went is told. While they ring as one, they move as one: the twin's move is the item's.
  const twinOf = new Map<Reminded, Reminded>();
  for (const item of now) {
    // So do the entries of a window two subjects share (`StudyEvent.sharedBy`): one that moves away alone is told by its own mark.
    const entries = (item.event.sharedBy ?? []).map(({ event }): Reminded => ({ ...item, event }));
    const silent = item.twin ? [item.twin, ...entries] : entries;
    for (const each of [item, ...silent]) {
      const key = matchKey(each);
      if (key !== null) byKey.set(key, [...(byKey.get(key) ?? []), each]);
    }
    for (const each of silent) twinOf.set(each, item);
  }
  const current = (before ?? []).filter((mark) => (lastDayOf(mark) ?? today) >= today);
  const stored = new Map(current.map((mark) => [mark.key, mark]));
  const changes: DateChange[] = [];
  const marks: RemindedMark[] = [];
  for (const [key, items] of byKey) {
    const old = stored.get(key);
    const [item] = items;
    if (items.length > 1 || !item) {
      if (old) marks.push(old);
      continue;
    }
    marks.push(markOf(key, item));
    if (!old) continue;
    if (moved(old, item)) changes.push({ item, before: old, what: "moved" });
    if (item.kind === "exam" && item.place !== undefined && !NO_ROOM.test(item.place) && old.place !== item.place) {
      changes.push({ item, before: old, what: "room", firstRoom: old.place === undefined || NO_ROOM.test(old.place) });
    }
  }
  const told = new Set(changes.map((change) => change.item));
  const sameMove = (change: DateChange) => {
    const item = twinOf.get(change.item);
    return item !== undefined && told.has(item);
  };
  return { changes: changes.filter((change) => !sameMove(change)), marks };
}
