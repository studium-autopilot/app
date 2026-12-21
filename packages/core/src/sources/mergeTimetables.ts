/**
 * One timetable from the student's Alma timetable and the central timetable (already holding only the student's own parallel
 * group, `withMyGroups`). A central session is dropped when Alma has the same course in the same slot on the same day
 * (`sameCourse`, `sameSlot`), cancelled or not: Alma knows, and its room and status stay. One exception: a cancellation the
 * central data lists for that day (`cancelledBy: "source"`, from a course mail or the course page) cancels Alma's session
 * too, as Alma often learns of it last (B180, 17.11.2026); the cohort's unofficial word on it, Alma's remark on its date
 * (`remark`) and the course's teaching language (`language`) go onto Alma's session or series as well.
 * Alma sessions are never dropped, and sessions of one source never replace each other. Every room in one form (`roomName`):
 * the two sources write it differently.
 */
import type { CourseSeries, Session } from "../events/types";
import type { Timetable } from "../study/timetable/sessions";
import { titleKey } from "../text";
import { roomKey } from "./myGroup";
import { sameCourse, sameSlot } from "./sameSlot";
import { compareText } from "./order";
import { roomName } from "./roomName";
import { unofficialHint } from "./unofficial";

export interface TimetableSources {
  alma?: Timetable;
  central?: Timetable;
  /** Unfiltered central timetable for course metadata (such as `language`) when `central` was filtered by parallel groups. */
  centralAll?: Timetable;
}

interface Kept {
  session: Session;
  /** The session as its own source delivered it, before central c.t. corrections change `session`'s times. */
  original: Session;
  series: CourseSeries;
  layer: number;
}

export function mergeTimetables(sources: TimetableSources): Timetable {
  const layers = [sources.alma, sources.central];
  const keptByDate = new Map<string, Kept[]>();
  const keptSeries = new Map<string, CourseSeries>();

  layers.forEach((layer, index) => {
    if (!layer) return;
    const seriesById = new Map(layer.series.map((one) => [one.id, one]));
    for (const original of layer.sessions) {
      const series = seriesById.get(original.seriesId);
      if (!series) continue;
      const sameDay = keptByDate.get(original.date) ?? [];
      const winner = sameDay.find(
        (kept) => kept.layer < index && sameCourse(kept.series, series) && sameSlot(kept.session, original),
      );
      if (winner) {
        winner.session = withRemark(
          withUnofficial(withCancellation(withCtTimes(winner.session, original), original), original),
          original,
        );
        continue;
      }
      sameDay.push({ session: { ...original }, original, series, layer: index });
      keptByDate.set(original.date, sameDay);
      keptSeries.set(series.id, series);
    }
  });

  const metadata = sources.centralAll ?? sources.central;
  if (metadata) enrichAlmaLanguages(keptByDate, keptSeries, metadata);

  const sessions = [...keptByDate.values()]
    .flat()
    .map((kept) => withRoomNames(kept.session))
    .sort(
      (a, b) => compareText(a.date, b.date) || a.startMinute - b.startMinute || compareText(a.seriesId, b.seriesId),
    );
  return { series: [...keptSeries.values()], sessions };
}

function withRoomNames(session: Session): Session {
  const usual = session.usual?.room ? { usual: { ...session.usual, room: roomName(session.usual.room) } } : {};
  const unofficial = session.unofficial?.room
    ? { unofficial: { ...session.unofficial, room: roomName(session.unofficial.room) } }
    : {};
  return { ...session, ...(session.room ? { room: roomName(session.room) } : {}), ...usual, ...unofficial };
}

/**
 * The cohort's unofficial word on the central session goes onto Alma's, as far as it says something else than Alma (the chat's
 * "ab 08:30" reaches a student whose timetable comes from Alma too). Alma's own fields stay.
 */
function withUnofficial(winner: Session, replaced: Session): Session {
  if (!replaced.unofficial) return winner;
  const { unofficial: _known, ...rest } = winner;
  const hint = unofficialHint({ ...winner.unofficial, ...replaced.unofficial }, rest);
  return hint ? { ...rest, unofficial: hint } : rest;
}

/** Alma's remark on the central session's date ("Übung", "Nachholklausur") goes onto Alma's, which has none of its own. */
function withRemark(winner: Session, replaced: Session): Session {
  return replaced.remark && !winner.remark ? { ...winner, remark: replaced.remark } : winner;
}

/**
 * Enriches Alma series with the central course's teaching language (`language`) without adding sessions or series. Matches by
 * same day, course and slot first — narrowing simultaneous groups by room and requiring every matched candidate to agree on one
 * language — and falls back without a slot match only when semester, course and title all match unanimously.
 */
function enrichAlmaLanguages(
  keptByDate: ReadonlyMap<string, Kept[]>,
  keptSeries: Map<string, CourseSeries>,
  central: Timetable,
): void {
  const byId = new Map(central.series.map((one) => [one.id, one]));
  const centralByDate = new Map<string, Array<{ session: Session; series: CourseSeries }>>();
  for (const session of central.sessions) {
    const series = byId.get(session.seriesId);
    if (!series) continue;
    const list = centralByDate.get(session.date) ?? [];
    list.push({ session, series });
    centralByDate.set(session.date, list);
  }
  const slotCandidates = new Map<string, CourseSeries[]>();
  for (const [date, keptList] of keptByDate) {
    const onDate = centralByDate.get(date);
    if (!onDate?.length) continue;
    for (const kept of keptList) {
      const current = keptSeries.get(kept.series.id);
      if (!current || current.source !== "alma" || current.language) continue;
      const matched = onDate.filter(
        ({ session, series }) => sameCourse(current, series) && sameSlot(kept.original, session),
      );
      if (!matched.length) continue;
      const bucket = slotCandidates.get(current.id) ?? [];
      for (const { series } of narrowByRoom(kept.session.room, matched)) bucket.push(series);
      slotCandidates.set(current.id, bucket);
    }
  }
  for (const [id, current] of keptSeries) {
    if (current.source !== "alma" || current.language) continue;
    const fromSlots = slotCandidates.get(id);
    if (fromSlots?.length) {
      const language = unanimousLanguage(fromSlots);
      if (language) keptSeries.set(id, { ...current, language });
      continue;
    }
    const sameTitle = central.series.filter(
      (one) =>
        one.semester === current.semester &&
        sameCourse(current, one) &&
        titleKey(current.title) === titleKey(one.title),
    );
    const language = unanimousLanguage(sameTitle);
    if (language) keptSeries.set(id, { ...current, language });
  }
}

function narrowByRoom(almaRoom: string | undefined, matched: readonly { session: Session; series: CourseSeries }[]) {
  if (matched.length <= 1 || !almaRoom) return matched;
  const key = roomKey(almaRoom);
  if (!key) return matched;
  const byRoom = matched.filter(({ session }) => session.room !== undefined && roomKey(session.room) === key);
  return byRoom.length ? byRoom : matched;
}

function unanimousLanguage(candidates: readonly CourseSeries[]): string | undefined {
  if (!candidates.length || !candidates.every((one) => Boolean(one.language))) return undefined;
  const languages = new Set(candidates.map((one) => one.language));
  return languages.size === 1 ? candidates[0]?.language : undefined;
}

/**
 * Alma may list a c.t. course with its nominal hours. When the replaced session runs exactly a quarter past to a quarter to,
 * that is the real time: keep the winner's room and status, take those times.
 */
function withCtTimes(winner: Session, replaced: Session): Session {
  const nominal = winner.startMinute % 60 === 0;
  const ct = replaced.startMinute === winner.startMinute + 15 && replaced.endMinute === winner.endMinute - 15;
  return nominal && ct ? { ...winner, startMinute: replaced.startMinute, endMinute: replaced.endMinute } : winner;
}

/** A course's own cancellation (not a break, which Alma knows) cancels the winner, which keeps its room and times. */
function withCancellation(winner: Session, replaced: Session): Session {
  if (replaced.status !== "cancelled" || replaced.cancelledBy !== "source" || winner.status === "cancelled")
    return winner;
  const { usual: _usual, ...rest } = winner;
  return { ...rest, status: "cancelled", cancelledBy: "source" };
}
