import { afterEach, describe, expect, it, vi } from "vitest";

const cleanups: Array<() => void> = [];
vi.mock("react", () => ({
  useRef: <T,>(initial: T) => ({ current: initial }),
  useEffect: (effect: () => void | (() => void)) => {
    const cleanup = effect();
    if (typeof cleanup === "function") cleanups.push(cleanup);
  },
}));

import { useEscape } from "./useEscape.web";

afterEach(() => {
  while (cleanups.length) cleanups.pop()?.();
});

describe("useEscape.web", () => {
  it("does not register a listener when disabled, so a closed selector never swallows Escape for an open sibling", () => {
    const listeners = new Map<string, Set<(event: KeyboardEvent) => void>>();
    const origAdd = globalThis.addEventListener;
    const origRemove = globalThis.removeEventListener;
    globalThis.addEventListener = ((type: string, fn: (event: KeyboardEvent) => void) => {
      let set = listeners.get(type);
      if (!set) listeners.set(type, (set = new Set()));
      set.add(fn);
    }) as typeof globalThis.addEventListener;
    globalThis.removeEventListener = ((type: string, fn: (event: KeyboardEvent) => void) => {
      listeners.get(type)?.delete(fn);
    }) as typeof globalThis.removeEventListener;

    try {
      const closedCallback = vi.fn();
      const openCallback = vi.fn();
      // First selector mounted closed, second selector mounted open.
      useEscape(closedCallback, false);
      useEscape(openCallback, true);

      expect(listeners.get("keydown")?.size).toBe(1);

      let stopped = false;
      const event = {
        key: "Escape",
        stopImmediatePropagation: () => {
          stopped = true;
        },
        preventDefault: vi.fn(),
      } as unknown as KeyboardEvent;

      for (const fn of [...(listeners.get("keydown") ?? [])]) {
        if (stopped) break;
        fn(event);
      }

      expect(closedCallback).not.toHaveBeenCalled();
      expect(openCallback).toHaveBeenCalledTimes(1);
    } finally {
      while (cleanups.length) cleanups.pop()?.();
      globalThis.addEventListener = origAdd;
      globalThis.removeEventListener = origRemove;
    }
  });
});
