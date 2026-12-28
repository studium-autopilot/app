/**
 * Learning options as in Anki's deck options: daily limits (per module and across all modules), learning and relearning steps,
 * desired retention, maximum interval, leech threshold, when a day begins, sibling burying and the order of new cards; plus a
 * daily goal and keeping up with exams, which Anki doesn't have. One set for all decks; the FSRS weights and fuzz are fixed (what
 * a student's own answers say about their memory lies on top, `memoryFit.ts`).
 *
 * A change applies from then on, as in Anki: the stored row keeps every version with the time it took effect, and a replay
 * schedules each event with the version of its time, so cached states never move when a student changes an option. Only the
 * newest version's limits and order count, for today's plan.
 */
import { FSRS6_DEFAULT_WEIGHTS } from "./fsrs";

export interface SchedulingOptions {
  /** Target recall probability. */
  desiredRetention: number;
  /** Minutes. */
  learningSteps: readonly number[];
  relearningSteps: readonly number[];
  /** Days. */
  maximumInterval: number;
  /** Berlin hour (0–23) at which a learning day begins. */
  dayStartHour: number;
  /** Lapses at which a card is marked as a leech (0: never). Leeches are never suspended automatically. */
  leechThreshold: number;
  fuzz: boolean;
  /** FSRS-6 parameters (21). */
  weights: readonly number[];
}

export type NewOrder = "deck" | "random";

export interface DayPlanOptions {
  newPerModule: number;
  newTotal: number;
  reviewsPerModule: number;
  reviewsTotal: number;
  /** At most one card of a note per day; its other cards wait until tomorrow. */
  burySiblings: boolean;
  /** New cards in deck order, or in a random order that is the same on every device. */
  newOrder: NewOrder;
  /** Cards finished a day after which a session offers to stop (0: no goal); it never holds a card back. */
  dailyGoal: number;
  /** New cards keep up with the module's exam, above the limits if need be (`examPrep.ts`). */
  examPace: boolean;
}

export type LearningOptions = SchedulingOptions & DayPlanOptions;

/** What a student can change. */
export type EditableOptions = Omit<LearningOptions, "fuzz" | "weights">;

export const DEFAULT_LEARNING_OPTIONS: Readonly<LearningOptions> = Object.freeze({
  desiredRetention: 0.9,
  learningSteps: Object.freeze([1, 10]),
  relearningSteps: Object.freeze([10]),
  maximumInterval: 36500,
  dayStartHour: 4,
  leechThreshold: 8,
  fuzz: true,
  weights: FSRS6_DEFAULT_WEIGHTS,
  newPerModule: 20,
  newTotal: 20,
  reviewsPerModule: 200,
  reviewsTotal: 200,
  burySiblings: true,
  newOrder: "deck",
  dailyGoal: 50,
  examPace: true,
});

/** Whole-number options and their bounds. */
export const OPTION_RANGES = Object.freeze({
  newPerModule: [0, 9999],
  newTotal: [0, 9999],
  reviewsPerModule: [0, 9999],
  reviewsTotal: [0, 9999],
  dailyGoal: [0, 9999],
  maximumInterval: [1, 36500],
  dayStartHour: [0, 23],
  leechThreshold: [0, 99],
} as const);
export const RETENTION_RANGE = Object.freeze([0.7, 0.99] as const);
const MAX_STEPS = 10;
/** A year, in minutes. */
const MAX_STEP = 525_600;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isSteps = (value: unknown): value is number[] =>
  Array.isArray(value) &&
  value.length <= MAX_STEPS &&
  value.every((m) => typeof m === "number" && m > 0 && m <= MAX_STEP);

/** A stored value field by field: what is missing or invalid takes its default, so a damaged row never stops learning. */
export function normalizeLearningOptions(raw: unknown): LearningOptions {
  const value = isRecord(raw) ? raw : {};
  const out: LearningOptions = { ...DEFAULT_LEARNING_OPTIONS };
  for (const [key, [min, max]] of Object.entries(OPTION_RANGES) as [
    keyof typeof OPTION_RANGES,
    readonly [number, number],
  ][]) {
    const n = value[key];
    if (typeof n === "number" && Number.isInteger(n) && n >= min && n <= max) out[key] = n;
  }
  const retention = value.desiredRetention;
  if (typeof retention === "number" && retention >= RETENTION_RANGE[0] && retention <= RETENTION_RANGE[1])
    out.desiredRetention = retention;
  if (isSteps(value.learningSteps)) out.learningSteps = value.learningSteps;
  if (isSteps(value.relearningSteps)) out.relearningSteps = value.relearningSteps;
  if (typeof value.burySiblings === "boolean") out.burySiblings = value.burySiblings;
  if (typeof value.examPace === "boolean") out.examPace = value.examPace;
  if (value.newOrder === "deck" || value.newOrder === "random") out.newOrder = value.newOrder;
  return out;
}

const UNIT_MINUTES: Readonly<Record<string, number>> = { s: 1 / 60, m: 1, h: 60, d: 1440 };

/** Steps as Anki writes them, "1m 10m 1h 1d" (a bare number is minutes); null when a part isn't a time or there are too many. */
export function parseSteps(text: string): number[] | null {
  const parts = text
    .trim()
    .split(/[\s;]+/)
    .filter(Boolean);
  const steps: number[] = [];
  for (const part of parts) {
    const match = /^(\d+(?:[.,]\d+)?)([smhd]?)$/i.exec(part);
    if (!match) return null;
    const minutes = Number(match[1]!.replace(",", ".")) * UNIT_MINUTES[(match[2] || "m").toLowerCase()]!;
    if (!(minutes > 0) || minutes > MAX_STEP) return null;
    steps.push(minutes);
  }
  return steps.length <= MAX_STEPS ? steps : null;
}

export function formatSteps(steps: readonly number[]): string {
  const one = (m: number) =>
    m >= 1440 && m % 1440 === 0
      ? `${m / 1440}d`
      : m >= 60 && m % 60 === 0
        ? `${m / 60}h`
        : Number.isInteger(m)
          ? `${m}m`
          : `${Math.round(m * 60)}s`;
  return steps.map(one).join(" ");
}

/** One stored version: its scheduling part applies to events from `from` on. */
export interface OptionsVersion {
  from: number;
  options: LearningOptions;
}

/** The stored row `{ versions }`, oldest first; versions that aren't one are left out. */
export function readOptionVersions(raw: unknown): OptionsVersion[] {
  const list = isRecord(raw) && Array.isArray(raw.versions) ? raw.versions : [];
  return list
    .filter(
      (v): v is { from: number; options: unknown } =>
        isRecord(v) && typeof v.from === "number" && Number.isFinite(v.from),
    )
    .map((v) => ({ from: v.from, options: normalizeLearningOptions(v.options) }))
    .sort((a, b) => a.from - b.from);
}

/** The stored row: every version without the fixed parts. */
export function optionVersionsRow(versions: readonly OptionsVersion[]): {
  versions: { from: number; options: EditableOptions }[];
} {
  return {
    versions: versions.map(({ from, options: { fuzz: _fuzz, weights: _weights, ...editable } }) => ({
      from,
      options: editable,
    })),
  };
}

/** The options an event at `t` is scheduled with. */
export function optionsAt(versions: readonly OptionsVersion[], t: number): LearningOptions {
  let out: LearningOptions = DEFAULT_LEARNING_OPTIONS;
  for (const v of versions) if (v.from <= t) out = v.options;
  return out;
}

/** The options of today's plan and of the rating buttons: the newest version. */
export const currentOptions = (versions: readonly OptionsVersion[]): LearningOptions =>
  versions[versions.length - 1]?.options ?? DEFAULT_LEARNING_OPTIONS;

const SCHEDULING: readonly (keyof EditableOptions)[] = [
  "desiredRetention",
  "learningSteps",
  "relearningSteps",
  "maximumInterval",
  "dayStartHour",
  "leechThreshold",
];
const same = (a: unknown, b: unknown) =>
  Array.isArray(a) && Array.isArray(b) ? a.length === b.length && a.every((x, i) => x === b[i]) : a === b;

/**
 * The earliest time from which `after` schedules an event differently from `before` (limits, goal and order don't schedule), or
 * null when they agree at every time. After a sync brought another device's options: when an event at or after that time is
 * already applied here, every card is replayed.
 */
export function optionsChangedFrom(before: readonly OptionsVersion[], after: readonly OptionsVersion[]): number | null {
  const starts = [
    ...new Set([Number.MIN_SAFE_INTEGER, ...before.map((v) => v.from), ...after.map((v) => v.from)]),
  ].sort((a, b) => a - b);
  for (const t of starts) {
    const a = optionsAt(before, t);
    const b = optionsAt(after, t);
    if (!SCHEDULING.every((key) => same(a[key], b[key]))) return t;
  }
  return null;
}

/**
 * The versions after a change. A new version starts after the latest event (`lastEventT`, which may lie ahead of `now` after a
 * sync), so no cached state was computed with options it doesn't have. Limits and order only, or nothing learned since the
 * newest version began: that version is changed in place, so trying out values doesn't grow the row.
 */
export function withOptions(
  versions: readonly OptionsVersion[],
  patch: Partial<EditableOptions>,
  now: number,
  lastEventT: number,
): OptionsVersion[] {
  const last = versions[versions.length - 1];
  const options = normalizeLearningOptions({ ...(last?.options ?? DEFAULT_LEARNING_OPTIONS), ...patch });
  if (last && (lastEventT < last.from || SCHEDULING.every((key) => same(last.options[key], options[key])))) {
    return [...versions.slice(0, -1), { from: last.from, options }];
  }
  return [...versions, { from: Math.max(now, lastEventT + 1), options }];
}
