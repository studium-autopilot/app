/**
 * Timelines for the widgets from one snapshot: an entry now, at every Berlin midnight of the coming week, when a shown deadline
 * passes, (for "Heute" and "Nächste Veranstaltung") when a session starts or ends, and (for "Lernen") when a learning day starts.
 * WidgetKit switches entries on its own, so the widgets stay right for a week without the app running. Entries that would look
 * the same as the one before are dropped.
 */
import { addDays, berlinToUtc, toBerlin, type BerlinTime, type WidgetSnapshot } from "@studium-autopilot/core";
import type { WidgetLearning } from "../src/services/widgetLearning";
import { type ColourSet, DEFAULT_COLOUR_SET } from "../src/ui/tokens";
import { widgetColours } from "./colours";
import { dueChanges } from "./due";
import { learnAt } from "./learn";
import { classProps, sessionChanges } from "./nextClass";
import type { ClassProps, LearnProps, NextProps, TodayProps, WeekProps } from "./props";
import { SMALLEST_SIZES, type WidgetSizes } from "./size";
import { nextProps, todayProps } from "./today";
import { weekProps } from "./week";

export const TIMELINE_DAYS = 7;
/** WidgetKit keeps a timeline in memory; a week of entries for a busy timetable stays far below this. */
export const TIMELINE_MAX_ENTRIES = 60;

export interface TimelineEntry<P> {
  date: Date;
  props: P;
}

export interface WidgetTimelines {
  next: TimelineEntry<NextProps>[];
  today: TimelineEntry<TodayProps>[];
  week: TimelineEntry<WeekProps>[];
  nextClass: TimelineEntry<ClassProps>[];
  learn: TimelineEntry<LearnProps>[];
}

const NO_LEARNING: WidgetLearning = { plan: [], cards: [] };

function timeline<P>(instants: readonly number[], propsAt: (at: BerlinTime, ms: number) => P): TimelineEntry<P>[] {
  const entries: TimelineEntry<P>[] = [];
  let previous = "";
  for (const ms of [...new Set(instants)].sort((a, b) => a - b)) {
    const props = propsAt(toBerlin(ms), ms);
    const json = JSON.stringify(props);
    if (json === previous) continue;
    previous = json;
    entries.push({ date: new Date(ms), props });
    if (entries.length === TIMELINE_MAX_ENTRIES) break;
  }
  return entries;
}

/**
 * The entries carry their colours, so they are in the student's colour set, and their texts are set for the widgets' `sizes` on
 * this device (`widgetSizes`): the week's boxes, the small and medium widgets' titles and rows. `now` is the instant the snapshot
 * was made (`snapshot.generatedAt`), so demo mode and tests keep their clock.
 */
export function widgetTimelines(
  snapshot: WidgetSnapshot,
  learning: WidgetLearning = NO_LEARNING,
  colourSet: ColourSet = DEFAULT_COLOUR_SET,
  sizes: WidgetSizes = SMALLEST_SIZES,
  now: number = snapshot.generatedAt,
): WidgetTimelines {
  const colours = widgetColours(colourSet);
  const from = toBerlin(now);
  // A week of Berlin wall time, not 7 × 24 h: across the clock change in October that is an hour more, in March an hour less.
  const until = berlinToUtc(addDays(from.date, TIMELINE_DAYS), from.minute);
  const upcoming = (ms: number) => ms > now && ms <= until;
  const midnights = Array.from({ length: TIMELINE_DAYS }, (_, i) => berlinToUtc(addDays(from.date, i + 1), 0));
  const duePasses = dueChanges(snapshot, from, TIMELINE_DAYS)
    .map((t) => berlinToUtc(t.date, t.minute))
    .filter(upcoming);
  const sessionEnds = snapshot.weeks
    .flatMap((week) => week.sessions)
    .filter((session) => !session.placeholder)
    .map((session) => berlinToUtc(session.date, session.endMinute))
    .filter(upcoming);
  const sessionMoves = sessionChanges(snapshot)
    .map((t) => berlinToUtc(t.date, t.minute))
    .filter(upcoming);
  const learningDays = learning.cards.map((entry) => entry.from).filter(upcoming);
  return {
    next: timeline([now, ...midnights, ...duePasses], (at) => nextProps(snapshot, at, colours, sizes)),
    today: timeline([now, ...midnights, ...duePasses, ...sessionEnds], (at) =>
      todayProps(snapshot, at, colours, sizes),
    ),
    week: timeline([now, ...midnights], (at) => weekProps(snapshot, at, colours, sizes.large)),
    nextClass: timeline([now, ...midnights, ...sessionMoves], (at) => classProps(snapshot, at)),
    learn: timeline([now, ...midnights, ...learningDays], (_, ms) => learnAt(learning, ms, colours)),
  };
}
