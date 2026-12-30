/**
 * The Lernplan as a combination lock: a ring per module, a segment per chapter, drawn from short pills laid along the circle (the
 * app has no vector drawing, and a new native part would keep the page from installed apps). Pure geometry; `PlanRings` draws it.
 */
import type { PlanSnapshot } from "../../services/planView";

export interface RingModule {
  code: string;
  /** Per chapter whether it is lit. */
  lit: readonly boolean[];
}

export interface Pill {
  /** Clockwise from twelve o'clock, in degrees: the pill's middle. */
  angle: number;
  length: number;
}

export interface Ring {
  code: string;
  radius: number;
  width: number;
  segments: readonly { lit: boolean; pills: readonly Pill[] }[];
}

/** More rings would be hairlines. */
const MOST_RINGS = 8;
/** How much of the radius the rings take; the rest is the lock's open middle. */
const BAND = 0.76;
/** A few rings don't grow into tyres: the most of the lock's size one takes with its gap. */
const WIDEST = 0.09;
/** How far, in points, an arc drawn as straight pills may stray from its circle: less than a phone's pixel. */
const STRAY = 0.1;
/** Segments a module without a chapter list gets: how many it will have, nobody knows yet. */
const UNKNOWN = 12;
const DEGREES = 180 / Math.PI;

/** The rings in a square of `size`, the last module outside. */
export function ringsOf(modules: readonly RingModule[], size: number): Ring[] {
  const shown = modules.slice(0, MOST_RINGS);
  const step = Math.min(((size / 2) * BAND) / Math.max(1, shown.length), size * WIDEST);
  const width = step * 0.74;
  return shown.map(({ code, lit }, i) => {
    const radius = size / 2 - width / 2 - (shown.length - 1 - i) * step;
    // Round ends need their width and a gap: an inner ring with more chapters than fit shows the same share with fewer.
    const most = Math.max(3, Math.floor((2 * Math.PI * radius) / (width * 1.9)));
    const chapters = Math.max(1, lit.length);
    const count = Math.min(chapters, most);
    const each = 360 / count;
    const gap = count === 1 ? 0 : ((width * 1.32) / radius) * DEGREES;
    const pills = Math.ceil((each - gap) / (2 * Math.acos(1 - STRAY / radius) * DEGREES));
    const span = (each - gap) / pills;
    return {
      code,
      radius,
      width,
      segments: inSegments(lit, count).map((on, s) => ({
        lit: on,
        pills: Array.from({ length: pills }, (_unused, p) => ({
          angle: s * each + gap / 2 + (p + 0.5) * span,
          length: (span / DEGREES) * radius + width,
        })),
      })),
    };
  });
}

/**
 * `lit` in `count` segments: as many lit as the share of the chapters that are, never none or all where that isn't so, and those
 * lit whose own chapters are most.
 */
function inSegments(lit: readonly boolean[], count: number): boolean[] {
  if (lit.length <= count) return Array.from({ length: count }, (_, s) => lit[s] ?? false);
  const done = lit.filter(Boolean).length;
  const shown = Math.min(
    done < lit.length ? count - 1 : count,
    Math.max(done ? 1 : 0, Math.round((done * count) / lit.length)),
  );
  const segments = Array.from({ length: count }, (_, s) => {
    const own = lit.slice(Math.floor((s * lit.length) / count), Math.floor(((s + 1) * lit.length) / count));
    return { s, share: own.filter(Boolean).length / own.length };
  });
  const most = new Set(
    segments
      .sort((a, b) => b.share - a.share || a.s - b.s)
      .slice(0, shown)
      .map(({ s }) => s),
  );
  return Array.from({ length: count }, (_, s) => most.has(s));
}

type Plan = Pick<PlanSnapshot, "modules" | "without">;

const byCode = (a: RingModule, b: RingModule) => (a.code < b.code ? -1 : a.code > b.code ? 1 : 0);

/** The lock with what is really understood so far, for while an assistant fills it: a ring keeps its place as its list comes. */
export const ringsNow = (plan: Plan): RingModule[] =>
  [
    ...plan.modules.map((m) => ({ code: m.moduleCode, lit: m.chapters.map((c) => c.share >= 1) })),
    ...plan.without.map((m) => ({ code: m.moduleCode, lit: Array.from({ length: UNKNOWN }, () => false) })),
  ].sort(byCode);

/** How far each ring is lit on the locked page: a picture of a plan in use, never a claim about this student's. */
const SAMPLE = [0.85, 0.5, 0.7, 0.35, 0.62, 0.45, 0.75, 0.55];

export const ringsLocked = (plan: Plan): RingModule[] =>
  ringsNow(plan).map(({ code, lit }, i) => ({
    code,
    lit: lit.map((_, c) => c < lit.length * SAMPLE[i % SAMPLE.length]!),
  }));

export const ringsOpen = (plan: Plan): RingModule[] =>
  ringsNow(plan).map(({ code, lit }) => ({ code, lit: lit.map(() => true) }));
