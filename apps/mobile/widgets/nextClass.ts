/**
 * Props of the lock-screen widget "Nächste Veranstaltung" at one moment: the session running now or the next one, with its room.
 * Cancelled sessions are skipped, so the widget always names a room the student can go to; a changed room or time is marked.
 * Code and kind only, never the course title (`props.ts`).
 */
import { addDays, planWeek, type BerlinTime, type WidgetSession, type WidgetSnapshot } from "@studium-autopilot/core";
import { roomForm } from "../src/ui/charts/pure";
import {
  COURSE_KIND_LABEL,
  joinParts,
  shortDate,
  time,
  timeRange,
  unofficialLabel,
  weekdayShort,
} from "../src/ui/text";
import type { ClassItem, ClassProps } from "./props";
import { ALMA_ONLY, emptyWeekText } from "./today";

/** The session that hasn't ended at `at`, soonest first; cancelled and placeholder sessions don't count. */
export function nextSession(snapshot: WidgetSnapshot, at: BerlinTime): WidgetSession | null {
  let next: WidgetSession | null = null;
  for (const session of snapshot.weeks.flatMap((week) => week.sessions)) {
    if (session.placeholder || session.cancelReason !== null) continue;
    if (session.date < at.date || (session.date === at.date && session.endMinute <= at.minute)) continue;
    if (!next || session.date < next.date || (session.date === next.date && session.startMinute < next.startMinute))
      next = session;
  }
  return next;
}

/** `onlyAlma`: a class on a day to come, before which another university may have one. */
function classItem(session: WidgetSession, at: BerlinTime, onlyAlma = false): ClassItem {
  const kind = COURSE_KIND_LABEL[session.kind];
  const code = session.moduleCode ?? kind;
  const today = session.date === at.date;
  const running = today && session.startMinute <= at.minute;
  const day = running
    ? "jetzt"
    : today
      ? "heute"
      : session.date === addDays(at.date, 1)
        ? "morgen"
        : weekdayShort(session.date);
  const range = timeRange(session.startMinute, session.endMinute);
  const when = running
    ? `jetzt bis ${time(session.endMinute)}`
    : `${today ? "heute" : day === "morgen" ? "morgen" : shortDate(session.date, at.date)} ${range}`;
  const room = session.room ?? (session.online ? "online" : "");
  const lead = running ? "jetzt" : today ? time(session.startMinute) : `${day} ${time(session.startMinute)}`;
  return {
    title: joinParts(session.moduleCode, kind),
    code,
    when,
    start: time(session.startMinute),
    day,
    room: joinParts(room, unofficialLabel(session.unofficial), onlyAlma && ALMA_ONLY.trim()),
    changed: session.exception,
    // The chat's word after the room, in words: the lock screen has no ⓘ to tap. The room in the week's shortest form ("HS 21"):
    // the line above the clock ends at about 25 characters, and "Kupferbau, Hörsa…" named no room (review 13.12.).
    inline: joinParts(`${lead} ${code}`, room && roomForm(room, "number"), unofficialLabel(session.unofficial)),
  };
}

export function classProps(snapshot: WidgetSnapshot, at: BerlinTime): ClassProps {
  const next = nextSession(snapshot, at);
  const week = snapshot.weeks.find((w) => w.monday === planWeek(at.date).monday);
  return {
    items: next ? [classItem(next, at, snapshot.onlyAlma && next.date !== at.date)] : [],
    empty: emptyWeekText(week?.empty ?? null, at.date, snapshot.onlyAlma),
  };
}

/** Instants within the timeline at which the shown session changes: each start ("jetzt") and end. */
export function sessionChanges(snapshot: WidgetSnapshot): BerlinTime[] {
  return snapshot.weeks
    .flatMap((week) => week.sessions)
    .filter((session) => !session.placeholder && session.cancelReason === null)
    .flatMap((session) => [
      { date: session.date, minute: session.startMinute },
      { date: session.date, minute: session.endMinute },
    ]);
}
