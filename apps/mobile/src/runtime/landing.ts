import type { ComponentRef, RefCallback } from "react";
import type { View } from "react-native";

type Shown = ComponentRef<typeof View>;

/** The parts of Heute the first start comes down on, measured where they really stand. */
export type LandingSpot = "greeting" | "week" | "grid";

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type Spots = Partial<Record<LandingSpot, Rect>>;

const views = new Map<LandingSpot, Shown>();
const refs = new Map<LandingSpot, RefCallback<Shown>>();

/** The ref of a part of Heute; one function per spot, so a render never detaches it. */
export function landingRef(spot: LandingSpot): RefCallback<Shown> {
  const known = refs.get(spot);
  if (known) return known;
  const ref: RefCallback<Shown> = (view) => {
    if (view) views.set(spot, view);
    else views.delete(spot);
  };
  refs.set(spot, ref);
  return ref;
}

const measure = (spot: LandingSpot): Promise<Rect | null> =>
  new Promise((resolve) => {
    const view = views.get(spot);
    if (!view) return resolve(null);
    view.measureInWindow((x, y, width, height) => resolve(height > 0 ? { x, y, width, height } : null));
  });

/**
 * Where the asked parts stand in the window, once they have stood still for two looks in a row; what isn't there by `limitMs` (the
 * hours of a week without lectures) is missing in the answer. Never throws and never waits longer.
 */
export async function landingSpots(asked: readonly LandingSpot[], limitMs: number): Promise<Spots> {
  const until = Date.now() + limitMs;
  let before = "";
  for (;;) {
    const found = await Promise.all(asked.map(async (spot) => [spot, await measure(spot)] as const));
    const spots: Spots = Object.fromEntries(found.filter(([, rect]) => rect !== null));
    const now = JSON.stringify(spots);
    if ((now === before && Object.keys(spots).length === asked.length) || Date.now() > until) return spots;
    before = now;
    await new Promise((resolve) => setTimeout(resolve, 32));
  }
}
