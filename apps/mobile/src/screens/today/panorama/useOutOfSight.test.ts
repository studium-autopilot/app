import { beforeEach, expect, it, vi } from "vitest";

/** `renderUi` runs no effects: one state, its effect run at once. */
const state = vi.hoisted(() => ({ value: false, cleanup: undefined as (() => void) | undefined }));
vi.mock("react", () => ({
  useState: () => [state.value, (next: boolean) => void (state.value = next)],
  useEffect: (run: () => (() => void) | undefined) => void (state.cleanup = run()),
}));
import { useOutOfSight, type Scrolled } from "./useOutOfSight";

const scrolled: Scrolled = { current: null };
beforeEach(() => {
  state.value = false;
  useOutOfSight(scrolled, 240);
});

it("says so once the block has left the screen, and takes it back when it returns", () => {
  const useAfter = (offset: number) => {
    scrolled.current?.(offset);
    return useOutOfSight(scrolled, 240);
  };
  expect([-56, 240, 241, 900, 120].map(useAfter)).toEqual([false, false, true, true, false]);
});

it("lets go of the page's scroll when it goes", () => {
  state.cleanup?.();
  expect(scrolled.current).toBeNull();
});
