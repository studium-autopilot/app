import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ScrollViewInstance } from "react-native";

/** React's hooks for one component, effects included: `renderUi` renders statically and runs none. */
const react = vi.hoisted(() => {
  type Effect = { deps: readonly unknown[]; cleanup: (() => void) | undefined };
  const slots: unknown[] = [];
  let at = 0;
  let stale = false;
  let effects: (() => void)[] = [];
  return {
    context: 0,
    useState<T>(initial: T): [T, (next: T) => void] {
      const slot = at++;
      if (!(slot in slots)) slots[slot] = initial;
      const set = (next: T) => {
        stale ||= !Object.is(slots[slot], next);
        slots[slot] = next;
      };
      return [slots[slot] as T, set];
    },
    useRef<T>(initial: T): { current: T } {
      const slot = at++;
      return (slots[slot] ??= { current: initial }) as { current: T };
    },
    useEffect(run: () => (() => void) | undefined, deps: readonly unknown[]) {
      const slot = at++;
      const last = slots[slot] as Effect | undefined;
      if (last?.deps.every((dep, i) => Object.is(dep, deps[i]))) return;
      effects.push(() => {
        last?.cleanup?.();
        slots[slot] = { deps, cleanup: run() };
      });
    },
    /** Renders until nothing changes any more; `commit` gets each render's result before its effects run, as the native view does. */
    render<T>(component: () => T, commit: (result: T) => void) {
      do {
        stale = false;
        at = 0;
        effects = [];
        commit(component());
        for (const effect of effects) effect();
      } while (stale);
    },
    reset() {
      slots.length = 0;
    },
  };
});
vi.mock("react", () => ({
  createContext: () => ({ Provider: null }),
  useContext: () => react.context,
  useEffect: react.useEffect,
  useRef: react.useRef,
  useState: react.useState,
}));
const page = vi.hoisted(() => ({ focused: true, navigation: { isFocused: (): boolean => true } }));
vi.mock("expo-router", () => ({ useNavigation: () => page.navigation }));

import { pageStart, usePageTop } from "./pageTop";

/** iOS's top of a page under the status bar. */
const TOP = -59;
/** Every scroll with whether the scroll view had `scrollToOverflowEnabled` by then. */
const scrolls: { y: number | undefined; overflow: boolean }[] = [];
let overflow = false;
const scroll = {
  current: { scrollTo: ({ y }: { y?: number }) => void scrolls.push({ y, overflow }) } as unknown as ScrollViewInstance,
};
const render = () =>
  react.render(
    () => usePageTop(scroll, TOP),
    (rising) => (overflow = rising),
  );
const tap = () => {
  react.context += 1;
  render();
};
const wait = (ms: number) => {
  vi.advanceTimersByTime(ms);
  render();
};

beforeEach(() => {
  vi.useFakeTimers();
  react.reset();
  react.context = 3;
  page.focused = true;
  page.navigation.isFocused = () => page.focused;
  scrolls.length = 0;
  render();
});
afterEach(() => vi.useRealTimers());

describe("usePageTop", () => {
  it("leaves a page alone that opens after earlier taps", () => {
    expect(scrolls).toEqual([]);
    expect(overflow).toBe(false);
  });

  it("scrolls to the top with the limit at the page's own inset lifted, for this scroll alone", () => {
    tap();
    expect(scrolls).toEqual([{ y: TOP, overflow: true }]);
    wait(1000);
    expect(overflow).toBe(false);
    expect(scrolls).toHaveLength(1);
  });

  it("scrolls again on a second tap during the first one's scroll, and lifts the limit for the whole of it", () => {
    tap();
    wait(400);
    tap();
    expect(scrolls).toEqual([
      { y: TOP, overflow: true },
      { y: TOP, overflow: true },
    ]);
    wait(400);
    expect(overflow).toBe(true);
    wait(400);
    expect(overflow).toBe(false);
  });

  it("leaves a page under another where it is, also once that one is gone", () => {
    page.focused = false;
    tap();
    page.focused = true;
    wait(1000);
    expect(scrolls).toEqual([]);
  });
});

describe("pageStart", () => {
  it("lifts a page's own head by the inset, never by a margin iOS counts twice", () => {
    expect(pageStart(62, -6, true)).toEqual({ inset: 56, top: 0 });
    expect(pageStart(24, 8, true)).toEqual({ inset: 24, top: 8 });
  });
  it("leaves every other page as it is", () => {
    expect(pageStart(62, -6, false)).toEqual({ inset: 62, top: -6 });
  });
});
