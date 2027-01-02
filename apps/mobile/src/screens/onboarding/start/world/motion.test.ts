import { beforeEach, describe, expect, it, vi } from "vitest";

/** A shared value that remembers what it was set to; an animation is what it ends at. */
class Remembered<T> {
  seen: T[];
  constructor(first: T) {
    this.seen = [first];
  }
  get value(): T {
    return this.seen[this.seen.length - 1] as T;
  }
  set value(next: T) {
    this.seen.push(next);
  }
}

const { stopped } = vi.hoisted(() => ({ stopped: [] as unknown[] }));
vi.mock("react", () => ({ useState: <T>(make: () => T) => [make()] }));
vi.mock("react-native-worklets", () => ({ scheduleOnUI: (run: () => void) => run() }));
vi.mock("react-native-reanimated", () => {
  const last = (_: number, animation: number) => animation;
  const ease = () => 0;
  return {
    useSharedValue: <T>(first: T) => new Remembered(first),
    cancelAnimation: (value: unknown) => stopped.push(value),
    Easing: { linear: ease, quad: ease, in: ease, out: ease, inOut: ease, bezier: ease },
    ...{ withSpring: (to: number) => to, withDelay: last, withRepeat: last },
    withSequence: (...all: number[]) => all[all.length - 1],
    withTiming: (to: number, _how?: unknown, ended?: (finished: boolean) => void) => {
      ended?.(true);
      return to;
    },
  };
});

import { clearFor, flyIn, wait } from "./flights";
import { lay, type Laid } from "./laying";
import { join, part, unjoin } from "./listing";
import { anchored, layNames } from "./names";
import { namesShot, shotOf, type Frame } from "./shots";
import { useWorld, type World } from "./useWorld";

const FRAME: Frame = { width: 390, height: 844, top: 59, bottom: 34, names: 210, large: false, wide: false };
const scene = { today: 2, lane: 0, words: 300 };
const one = () => 1;
const list = layNames(
  ["Biologie", "Chemie", "Physik"].map((name) => ({ key: name, kind: "name", name, degree: null, meta: null })),
  { large: one, small: one, fine: one, degree: one, meta: one },
  1,
  null,
);
let world: World;
const ty = () => (world.cam.ty as unknown as Remembered<number>).seen;

beforeEach(() => {
  world = useWorld(shotOf("start", FRAME, scene).cam);
});

describe("the list of programmes", () => {
  const far = 2;

  it("parts at the chosen row without the ground jumping first", () => {
    join(world, list, namesShot(FRAME, 0, far), false);
    world.roll.value = 0.7;
    const row = list.rows.find(({ key }) => key === "Physik")?.to.y ?? 0;
    const seen = world.cam.ty.value - world.roll.value - row;
    const before = ty().length;
    const { list: now, by } = anchored(list, "Physik");
    part(world, now, by, shotOf("semester", FRAME, scene), false);
    // The camera's first step moves it with the list; only then does it fly on.
    expect(ty()[before]).toBeCloseTo(seen);
    expect([world.names.value, world.roll.value, world.chosen.value]).toEqual([0, 0, 2]);
    expect(world.cam.ty.value).toBe(shotOf("semester", FRAME, scene).cam.ty);
  });

  it("goes back to the calendar from where the finger has pushed it", () => {
    join(world, list, namesShot(FRAME, 0, far), false);
    world.roll.value = 1.2;
    const before = ty().length;
    unjoin(world, shotOf("login", FRAME, scene), false);
    expect(ty()[before]).toBeCloseTo(far - 1.2);
    expect(world.names.value).toBe(0);
  });
});

describe("a road laid in another's place", () => {
  const how: Laid = { after: 60, still: false, deeper: 1.5, flags: 2 };
  const boxes = () => (world.boxes as unknown as Remembered<number>).seen;

  it("looks like the one before it in its first frame", () => {
    lay(world, [], how);
    expect(boxes()[1]).toBe(0);
    expect((world.deep as unknown as Remembered<number>).seen).toEqual([0, 1.5, 0]);
    expect([world.flags.value, world.flagsAt.value]).toEqual([1, 2]);
  });

  it("stands there whole at once for Reduce Motion", () => {
    lay(world, [], { ...how, still: true });
    expect(boxes()).toHaveLength(2);
    expect(boxes()[1]).toBeGreaterThan(5);
    expect(world.deep.value).toBe(0);
  });

  it("keeps every tile back until the first flight says when", () => {
    lay(world, [], { ...how, after: null });
    expect(world.boxes.value).toBeLessThan(0);
    flyIn(world, shotOf("start", FRAME, scene));
    expect(world.boxes.value).toBeGreaterThan(5);
  });
});

it("ends the wave where the university has answered, and brings cleared tiles back", () => {
  wait(world, true);
  expect(world.swell.value).toBe(1);
  expect(stopped).not.toContain(world.wave);
  wait(world, false);
  expect(world.swell.value).toBe(0);
  // Running on unseen it would have every frame drawn anew.
  expect(stopped).toContain(world.wave);
  clearFor(world, { x: 1, y: 2 });
  clearFor(world, null);
  expect([world.spot.value, world.cleared.value]).toEqual([{ x: 1, y: 2 }, 0]);
});
