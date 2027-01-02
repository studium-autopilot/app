/**
 * What Android's home-screen widgets get (`modules/home-widgets`): the iOS widgets' own entries (`timeline.ts`), so both say
 * the same words at the same moments. Three things differ. Each Android launcher gives a widget its own size and the student
 * may change it, so the texts are set once per size the placed widgets have, and always for two more (`ALWAYS`), for a widget
 * placed or resized before the app writes again: the module draws the largest set that fits. The colours, the same in every
 * entry, go once. And the week the entries cover has an end (`until`), after which the widget says so instead of showing its
 * last entry as if it were current. Two widgets for the lock screen get entries of their own, which hold nothing but what
 * iPhone's lock screen shows: never a module's name.
 */
import { addDays, berlinToUtc, toBerlin, type WidgetSnapshot } from "@studium-autopilot/core";
import type { WidgetLearning } from "../src/services/widgetLearning";
import type { ColourSet } from "../src/ui/tokens";
import { widgetColours } from "./colours";
import type {
  ClassItem,
  ClassProps,
  DueItem,
  LearnProps,
  NextProps,
  TodayProps,
  WeekProps,
  WidgetColours,
} from "./props";
import { SMALLEST_SIZES, type WidgetSize, type WidgetSizes } from "./size";
import { type TimelineEntry, TIMELINE_DAYS, TIMELINE_MAX_ENTRIES, widgetTimelines } from "./timeline";

/** The sizes of the widgets on the student's home screens, in dp, by widget. */
export interface PlacedSizes {
  next: readonly WidgetSize[];
  today: readonly WidgetSize[];
  week: readonly WidgetSize[];
}

/** The colours go once for all entries. */
type Plain<P> = Omit<P, "colours">;

/** One widget's entries, their texts set for a widget of this size or larger. */
export interface AndroidTimeline<P> {
  width: number;
  height: number;
  entries: { at: number; props: P }[];
  /** From here on the entries say nothing: the app has to write new ones. */
  until: number;
}

/** What the lock screen's rectangular widgets show (`NextDateWidget.tsx`, `NextClassWidget.tsx`), and the page a tap opens. */
export interface LockNextProps {
  items: Pick<DueItem, "head" | "headLines" | "countdown" | "stamp" | "route">[];
  empty: string;
}
export interface LockClassProps {
  items: Pick<ClassItem, "title" | "when" | "room" | "changed">[];
  empty: string;
}

export interface AndroidWidgets {
  colours: Pick<WidgetColours, "light" | "dark">;
  /** What a widget says after `until`. */
  outdated: string;
  next: AndroidTimeline<Plain<NextProps>>[];
  today: AndroidTimeline<Plain<TodayProps>>[];
  week: AndroidTimeline<Plain<WeekProps>>[];
  learn: AndroidTimeline<Plain<LearnProps>>[];
  lockNext: AndroidTimeline<LockNextProps>[];
  lockClass: AndroidTimeline<LockClassProps>[];
}

/** More sizes than a student has widgets; each costs a week of entries. */
const MAX_SIZES = 4;

/** The smallest a widget can be made (`minResizeWidth` and `minResizeHeight` in `res/xml`), and the smallest iPhone's. */
const ALWAYS: PlacedSizes = {
  next: [{ width: 130, height: 130 }, SMALLEST_SIZES.small],
  today: [{ width: 270, height: 130 }, SMALLEST_SIZES.medium],
  week: [{ width: 250, height: 250 }, SMALLEST_SIZES.large],
};

/** The room for a date's head on the lock screen: the narrowest widget there (`res/xml`) without its margins. */
const LOCK: WidgetSize = { width: 218, height: 68 };

/** In whole dp, each size once. */
function sizesToSet(placed: readonly WidgetSize[], always: readonly WidgetSize[]): WidgetSize[] {
  const sizes = new Map<string, WidgetSize>();
  for (const size of [...always, ...placed.slice(0, MAX_SIZES)]) {
    const whole = { width: Math.floor(size.width), height: Math.floor(size.height) };
    if (whole.width > 0 && whole.height > 0) sizes.set(`${whole.width}x${whole.height}`, whole);
  }
  return [...sizes.values()];
}

const plain = <P extends { colours: WidgetColours }>(
  timeline: readonly TimelineEntry<P>[],
): TimelineEntry<Plain<P>>[] => timeline.map(({ date, props: { colours: _, ...props } }) => ({ date, props }));

function set<P>(size: WidgetSize, timeline: readonly TimelineEntry<P>[], weekEnd: number): AndroidTimeline<P> {
  // A list cut at its limit ends with its last entry: what comes after that one isn't known.
  const cut = timeline.length === TIMELINE_MAX_ENTRIES ? timeline.at(-1)?.date.getTime() : undefined;
  return {
    ...size,
    entries: timeline.map(({ date, props }) => ({ at: date.getTime(), props })),
    until: cut ?? weekEnd,
  };
}

const lockNext = ({ date, props }: TimelineEntry<NextProps>): TimelineEntry<LockNextProps> => ({
  date,
  props: {
    items: props.items.map(({ head, headLines, countdown, stamp, route }) => ({
      head,
      headLines,
      countdown,
      stamp,
      route,
    })),
    empty: props.empty,
  },
});

const lockClass = ({ date, props }: TimelineEntry<ClassProps>): TimelineEntry<LockClassProps> => ({
  date,
  props: {
    items: props.items.map(({ title, when, room, changed }) => ({ title, when, room, changed })),
    empty: props.empty,
  },
});

export function androidWidgets(
  snapshot: WidgetSnapshot,
  learning: WidgetLearning | undefined,
  colourSet: ColourSet | undefined,
  placed: PlacedSizes,
): AndroidWidgets {
  const from = toBerlin(snapshot.generatedAt);
  const weekEnd = berlinToUtc(addDays(from.date, TIMELINE_DAYS), from.minute);
  const { light, dark } = widgetColours(colourSet);
  const timelines = (sizes: Partial<WidgetSizes>) =>
    widgetTimelines(snapshot, learning, colourSet, { ...SMALLEST_SIZES, ...sizes });
  return {
    colours: { light, dark },
    outdated: "Öffne die App, damit hier wieder der aktuelle Stand steht.",
    next: sizesToSet(placed.next, ALWAYS.next).map((size) =>
      set(size, plain(timelines({ small: size }).next), weekEnd),
    ),
    today: sizesToSet(placed.today, ALWAYS.today).map((size) =>
      set(size, plain(timelines({ medium: size }).today), weekEnd),
    ),
    week: sizesToSet(placed.week, ALWAYS.week).map((size) =>
      set(size, plain(timelines({ large: size }).week), weekEnd),
    ),
    // Its texts don't depend on its size.
    learn: [set(SMALLEST_SIZES.small, plain(timelines({}).learn), weekEnd)],
    lockNext: [set(LOCK, timelines({ lock: LOCK }).next.map(lockNext), weekEnd)],
    lockClass: [set(LOCK, timelines({}).nextClass.map(lockClass), weekEnd)],
  };
}
