/**
 * Timelines for the widgets from one snapshot: an entry now, at every Berlin midnight of the coming week, when a shown deadline
 * passes, (for "Heute" and "Nächste Veranstaltung") when a session starts or ends, and (for "Lernen") when a learning day starts.
 * WidgetKit switches entries on its own, so the widgets stay right for a week without the app running, and "Nächste Frist" for as
 * long as it knows a date, at most four weeks; then each asks for the app (`withEnds`). Entries that would look the same as the
 * one before are dropped.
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

const DAYS = 7;
/** "Nächste Frist" counts on past the week: the snapshot holds every open date, but only this week's and next week's sessions. */
const NEXT_DAYS = 28;
/** WidgetKit keeps a timeline in memory; a week of entries for a busy timetable stays far below this. */
const MAX_ENTRIES = 60;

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

/** What a widget says once its entries have ended; on the lock screen, which holds no sentence, `OUTDATED_SHORT`. */
export const OUTDATED = "Öffne die App, damit hier wieder der aktuelle Stand steht.";
const OUTDATED_SHORT = "App öffnen";

const NO_LEARNING: WidgetLearning = { plan: [], cards: [] };

/** So many days of Berlin wall time later, not times 24 h: across the clock change in October that is an hour more, in March one less. */
function daysAfter(ms: number, days: number): number {
  const from = toBerlin(ms);
  return berlinToUtc(addDays(from.date, days), from.minute);
}

function timeline<P>(instants: readonly number[], propsAt: (at: BerlinTime, ms: number) => P): TimelineEntry<P>[] {
  const entries: TimelineEntry<P>[] = [];
  let previous = "";
  for (const ms of [...new Set(instants)].sort((a, b) => a - b)) {
    const props = propsAt(toBerlin(ms), ms);
    const json = JSON.stringify(props);
    if (json === previous) continue;
    previous = json;
    entries.push({ date: new Date(ms), props });
    if (entries.length === MAX_ENTRIES) break;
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
  const before = (until: number) => (ms: number) => ms > now && ms <= until;
  const upcoming = before(daysAfter(now, DAYS));
  const midnightsOf = (days: number) =>
    Array.from({ length: days }, (_, i) => berlinToUtc(addDays(from.date, i + 1), 0));
  const midnights = midnightsOf(DAYS);
  const passes = dueChanges(snapshot, from, NEXT_DAYS).map((t) => berlinToUtc(t.date, t.minute));
  const duePasses = passes.filter(upcoming);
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
    next: timeline([now, ...midnightsOf(NEXT_DAYS), ...passes.filter(before(daysAfter(now, NEXT_DAYS)))], (at) =>
      nextProps(snapshot, at, colours, sizes),
    ),
    today: timeline([now, ...midnights, ...duePasses, ...sessionEnds], (at) =>
      todayProps(snapshot, at, colours, sizes),
    ),
    week: timeline([now, ...midnights], (at) => weekProps(snapshot, at, colours, sizes.large)),
    nextClass: timeline([now, ...midnights, ...sessionMoves], (at) => classProps(snapshot, at)),
    learn: timeline([now, ...midnights, ...learningDays], (_, ms) => learnAt(learning, ms, colours)),
  };
}

/**
 * The timelines with a last entry that asks for the app, since iOS keeps a widget's last entry as if it were current: after the
 * week the entries cover ("Nächste Frist": once it knows no date any more), or with the last entry where the list was cut at its
 * limit, as what comes after that one isn't known. It is the entry before it with its content taken out.
 */
export function withEnds(timelines: WidgetTimelines, generatedAt: number): WidgetTimelines {
  const week = daysAfter(generatedAt, DAYS);
  const end = <P>(timeline: TimelineEntry<P>[], outdated: Partial<P>, after = week): TimelineEntry<P>[] => {
    const last = timeline.at(-1);
    if (!last) return timeline;
    const date = timeline.length === MAX_ENTRIES ? last.date : new Date(after);
    return [...timeline.filter((entry) => entry.date < date), { date, props: { ...last.props, ...outdated } }];
  };
  const none = { items: [], empty: OUTDATED_SHORT };
  const lastDate = timelines.next.at(-1);
  const noDate = lastDate?.props.items.length === 0 ? Math.max(week, lastDate.date.getTime()) : undefined;
  return {
    next: end(timelines.next, { ...none, outdated: OUTDATED }, noDate ?? daysAfter(generatedAt, NEXT_DAYS)),
    today: end(timelines.today, {
      heading: "Heute",
      sessions: [],
      more: "",
      empty: OUTDATED,
      deadline: [],
      noDeadline: "",
    }),
    week: end(timelines.week, { heading: "Woche", weekLabel: "", days: [], hours: [], empty: OUTDATED }),
    nextClass: end(timelines.nextClass, none),
    learn: end(timelines.learn, {
      ...{ value: OUTDATED_SHORT, cards: "", progress: "", line: OUTDATED_SHORT, inline: OUTDATED_SHORT, count: "–" },
      outdated: OUTDATED,
    }),
  };
}
