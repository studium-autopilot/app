import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { pagerTurns, RESTS_MS } from "./pagerTurns";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

it("a page asked for wins over a swipe still on its way, the page already shown too", () => {
  const turned = vi.fn();
  const turns = pagerTurns(5);
  // Next week rolls in, and "Heute" is pressed before it has come to rest.
  turns.stands(6, turned);
  vi.advanceTimersByTime(RESTS_MS - 1);
  expect(turns.ask(5)).toBe(0);
  vi.runAllTimers();
  expect(turned).not.toHaveBeenCalled();
  // The pages roll back and rest where they were asked to; the next swipe counts again.
  turns.stands(5, turned);
  vi.runAllTimers();
  expect(turned).not.toHaveBeenCalled();
  turns.stands(6, turned);
  vi.runAllTimers();
  expect(turned.mock.calls).toEqual([[6]]);
  expect(turns.shows(6)).toBe(true);
});

it("hears nothing of pages already taken away", () => {
  const turned = vi.fn();
  const turns = pagerTurns(5);
  turns.stands(6, turned);
  turns.leave();
  expect(turns.stands(0, turned)).toBe(false);
  vi.runAllTimers();
  expect(turned).not.toHaveBeenCalled();
});
