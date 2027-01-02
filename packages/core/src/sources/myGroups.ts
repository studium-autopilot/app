/**
 * The student's exercise and tutorial groups. The central timetable has a course's parallel groups as one series each, and a
 * student attends one. Per course (semester, module, kind) that is the group Alma's timetable lists, else the one they are in
 * on ILIAS (`slotOfGroup`, `matchMyGroup`), else the one they chose. What ILIAS says is read from free text and can be read
 * wrongly, so a choice made against its group counts before it until ILIAS names another (`correctedKey`). Only that series
 * stays in the timetable (an Alma group in place of every central one); every group of the course remains an offer to choose
 * from. A course is a choice only while two of its groups or more take place: with one left, that one is in the week like a
 * lecture, and with none the course shows as cancelled. An ILIAS group Alma cancelled yields to the student's pick but stays
 * in the week beside it, so its cancellation is never silent.
 */
import type { CourseKind, CourseSeries } from "../events/types";
import type { ModuleCode } from "../moduleCode";
import { semesterOfDate } from "../study/semester/semesterName";
import { weekday } from "../time/isoDate";
import type { Timetable } from "../study/timetable/sessions";
import { slotOfGroup } from "./groupSlot";
import { groupLabel, matchMyGroup, type GroupDate, type GroupOffer } from "./myGroup";
import { isGroupKind } from "./sameSlot";
import { compareText } from "./order";

/** A group the student is in on ILIAS, as the memberships page lists it. */
export interface IliasGroupText {
  title: string;
  description: string;
  moduleCode: ModuleCode | null;
  /** From the page's heading; null: the current semester. */
  semester: string | null;
  /** The dated sessions inside the group, for one whose text names no time. */
  dates?: readonly GroupDate[];
}

export interface MyGroup {
  seriesId: string;
  via: "alma" | "ilias" | "choice";
  /** ILIAS's or Alma's own name for the group ("Gruppe 4"); they and the central data count groups differently. */
  label?: string;
  /** Alma cancelled it (a group the student chose or ILIAS names; never Alma's own): the student picks another. */
  cancelled?: true;
}

export interface CourseGroups {
  /** `semester|module|kind`: the key of the student's choice. */
  key: string;
  semester: string;
  moduleCode: ModuleCode;
  kind: CourseKind;
  /** Every parallel group, by weekday and time. */
  offers: readonly GroupOffer[];
  mine: MyGroup | null;
  /**
   * The student's ILIAS group when Alma cancelled it and their pick or "none" counts instead (`mine`): it stays in the week with
   * its cancelled dates, so its cancellation reaches them like any change to their sessions.
   */
  iliasCancelled?: MyGroup;
  /**
   * ILIAS names a group of this course that fits several offers, or one only as a guess (`slotOfGroup`): those, for the student
   * to pick from. Cancelled ones only where no running one fits (`matchMyGroup`), never as a guess.
   */
  candidates: readonly string[];
  /** The group ILIAS names for sure, also where the student corrected it. */
  ilias?: string;
  /** The student attends none of the groups (`NO_GROUP` chosen), so nothing asks for one. */
  declined: boolean;
  /**
   * Two of its groups or more take place, so the student has one to pick and the week keeps only theirs. False for a course left
   * with one or none, here only because the student's group is one Alma cancelled: every group of it stays in the week.
   */
  parallel: boolean;
}

/** The choice "none of these groups". */
export const NO_GROUP = "none";

/** A course's key (`CourseGroups.key`): `semester|module|kind`. */
export const keyOf = (course: { semester: string; moduleCode: ModuleCode; kind: CourseKind }) =>
  `${course.semester}|${course.moduleCode}|${course.kind}`;
/** Where a course's choice was made against the group ILIAS named: the key, among the choices, of that group's series. */
export const correctedKey = (key: string) => `${key}|ilias`;
const earlier = (a: GroupOffer, b: GroupOffer) => a.weekday - b.weekday || a.startMinute - b.startMinute;
/** A running group before one Alma cancelled, then the earlier in the week. */
const preferred = (a: GroupOffer, b: GroupOffer) =>
  Number(a.cancelled === true) - Number(b.cancelled === true) || earlier(a, b);
const groupNumber = (offer: GroupOffer) => Number.parseInt(offer.group ?? "", 10) || 0;
/** The picker's order, whatever the central data's: by weekday and time, groups at one time by number ("9" before "10"). */
const inOrder = (a: GroupOffer, b: GroupOffer) =>
  earlier(a, b) ||
  a.endMinute - b.endMinute ||
  groupNumber(a) - groupNumber(b) ||
  compareText(a.group ?? "", b.group ?? "") ||
  compareText(a.seriesId, b.seriesId);

/**
 * The courses with parallel groups and the student's group in each; `choices` maps a course key to the chosen series. An Alma
 * series of the same module, kind and semester is the student's group: Alma lists only the groups they are registered for.
 */
export function courseGroups(
  central: Timetable,
  alma: Timetable,
  ilias: readonly IliasGroupText[],
  choices: ReadonlyMap<string, string>,
  semester: string,
): CourseGroups[] {
  const courses = new Map<string, CourseGroups & { offers: GroupOffer[]; candidates: string[] }>();
  for (const offer of offersOf(central)) {
    const key = keyOf(offer);
    const course = courses.get(key) ?? {
      key,
      semester: offer.semester,
      moduleCode: offer.moduleCode,
      kind: offer.kind,
      offers: [],
      mine: null,
      candidates: [],
      declined: false,
      parallel: true,
    };
    course.offers.push(offer);
    courses.set(key, course);
  }
  for (const [key, course] of courses) {
    if (course.offers.length < 2) courses.delete(key);
    else course.offers.sort(inOrder);
  }
  const offers = [...courses.values()].flatMap((course) => course.offers);
  const courseOf = new Map(
    [...courses.values()].flatMap((course) =>
      course.offers.map((offer) => [offer.seriesId, { course, offer }] as const),
    ),
  );

  for (const group of ilias) {
    // A group whose text names no semester may be an earlier one's: its old sessions say nothing of this one.
    const home = group.semester ?? semester;
    const dates = (group.dates ?? []).filter(({ date }) => semesterOfDate(date) === home);
    const read = slotOfGroup(group.title, group.description, dates);
    const match = matchMyGroup(read?.slot ?? null, group.moduleCode, home, offers);
    if (match.kind !== "matched" && match.kind !== "ambiguous") continue;
    if (match.kind === "ambiguous" || !read?.sure) {
      const named = (match.kind === "matched" ? [match.seriesId] : match.candidates).map((id) => courseOf.get(id));
      // A guess never tells the student that their group is cancelled.
      for (const one of named)
        if (one && (read?.sure || !one.offer.cancelled)) one.course.candidates.push(one.offer.seriesId);
      continue;
    }
    const found = courseOf.get(match.seriesId);
    if (!found) continue;
    const { course, offer } = found;
    const current = course.mine ? courseOf.get(course.mine.seriesId)?.offer : undefined;
    // In two groups of one course at once: a running one, then the earlier in the week, whatever the page's order.
    if (current && preferred(current, offer) <= 0) continue;
    const label = groupLabel(group.title);
    course.mine = {
      seriesId: offer.seriesId,
      via: "ilias",
      ...(label ? { label } : {}),
      ...(offer.cancelled ? { cancelled: true as const } : {}),
    };
  }
  for (const series of alma.series) {
    const course =
      series.moduleCode === undefined
        ? undefined
        : courses.get(keyOf({ semester: series.semester, moduleCode: series.moduleCode, kind: series.kind }));
    if (course) course.mine = { seriesId: series.id, via: "alma", ...(series.group ? { label: series.group } : {}) };
  }
  for (const course of courses.values()) {
    // ILIAS's group wins over a choice unless the student chose against it or Alma cancelled it: then their pick, or "none",
    // counts until ILIAS names another running group, and a cancelled one stays beside it.
    const named = course.mine;
    if (named?.via === "ilias") course.ilias = named.seriesId;
    const corrected = named?.via === "ilias" && choices.get(correctedKey(course.key)) === named.seriesId;
    if (named && !named.cancelled && !corrected) continue;
    const chosen = choices.get(course.key);
    const found = chosen === undefined ? undefined : courseOf.get(chosen);
    if (chosen !== undefined && chosen !== named?.seriesId && found?.course === course) {
      course.mine = { seriesId: chosen, via: "choice", ...(found.offer.cancelled ? { cancelled: true as const } : {}) };
    } else if (chosen === NO_GROUP) {
      course.mine = null;
      course.declined = true;
    }
    if (named?.cancelled && course.mine !== named) course.iliasCancelled = named;
  }
  for (const [key, course] of courses) {
    course.parallel = course.offers.filter((offer) => !offer.cancelled).length > 1;
    if (!course.parallel && !course.mine?.cancelled) courses.delete(key);
  }
  return [...courses.values()].sort((a, b) => compareText(a.key, b.key));
}

/**
 * The timetable with only the student's group of each course (and their ILIAS group Alma cancelled beside a pick); that series
 * says how it became theirs and takes ILIAS's name. A course with fewer than two groups running keeps them all.
 */
export function withMyGroups(central: Timetable, courses: readonly CourseGroups[]): Timetable {
  const parallel = new Set(
    courses.flatMap((course) => (course.parallel ? course.offers.map((offer) => offer.seriesId) : [])),
  );
  // An Alma group isn't a central series: the course keeps none of its central groups, and Alma's sessions show.
  const mine = new Map(
    courses.flatMap((course) =>
      [course.mine, course.iliasCancelled].flatMap((group) =>
        group && group.via !== "alma" ? [[group.seriesId, { ...group, via: group.via }] as const] : [],
      ),
    ),
  );
  const kept = (id: string) => !parallel.has(id) || mine.has(id);
  const series = central.series
    .filter((s) => kept(s.id))
    .map((s): CourseSeries => {
      const group = mine.get(s.id);
      return group ? { ...s, myGroup: group.via, ...(group.label ? { group: group.label } : {}) } : s;
    });
  return { ...central, series, sessions: central.sessions.filter((session) => kept(session.seriesId)) };
}

/**
 * Exercise and tutorial series with a module, at the slot of their first held session. A group Alma cancelled holds none: it
 * comes at the slot of its first date, marked, so it never drops out of the choice.
 */
function offersOf(central: Timetable): GroupOffer[] {
  const cancelled = new Set(central.series.filter((series) => series.cancelled).map((series) => series.id));
  const first = new Map<string, Timetable["sessions"][number]>();
  for (const session of central.sessions) {
    const known = first.get(session.seriesId);
    const counts = session.status !== "cancelled" || cancelled.has(session.seriesId);
    if (counts && (!known || session.date < known.date)) first.set(session.seriesId, session);
  }
  return central.series.flatMap((series): GroupOffer[] => {
    const session = first.get(series.id);
    if (!isGroupKind(series.kind) || series.moduleCode === undefined || !session) return [];
    return [
      {
        seriesId: series.id,
        moduleCode: series.moduleCode,
        kind: series.kind,
        semester: series.semester,
        ...(series.group !== undefined ? { group: series.group } : {}),
        weekday: weekday(session.date),
        startMinute: session.startMinute,
        endMinute: session.endMinute,
        ...(session.room !== undefined ? { room: session.room } : {}),
        ...(series.cancelled ? { cancelled: true as const } : {}),
      },
    ];
  });
}
