import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { pagerTurns, RESTS_MS, STUCK_MS } from "./pagerTurns";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

it("a page asked for wins over a swipe still on its way, the page already shown too", () => {
  const turned = vi.fn();
  const stuck = vi.fn();
  const turns = pagerTurns(5);
  // Next week rolls in, and "Heute" is pressed before it has come to rest.
  turns.stands(6, turned, stuck);
  vi.advanceTimersByTime(RESTS_MS - 1);
  expect(turns.ask(5)).toBe(0);
  vi.runAllTimers();
  expect(turned).not.toHaveBeenCalled();
  // The pages roll back and rest where they were asked to; the next swipe counts again.
  turns.stands(5, turned, stuck);
  vi.runAllTimers();
  expect(turned).not.toHaveBeenCalled();
  turns.stands(6, turned, stuck);
  vi.runAllTimers();
  expect(turned.mock.calls).toEqual([[6]]);
  expect(turns.shows(6)).toBe(true);
});

it("hears nothing of pages already taken away", () => {
  const turned = vi.fn();
  const stuck = vi.fn();
  const turns = pagerTurns(5);
  turns.stands(6, turned, stuck);
  turns.leave();
  expect(turns.stands(0, turned, stuck)).toBe(false);
  vi.runAllTimers();
  expect(turned).not.toHaveBeenCalled();
});

it("doesn't take a stall on the way to the page asked for as a turn back", () => {
  const turned = vi.fn();
  const stuck = vi.fn();
  const turns = pagerTurns(5);
  // › pressed, and a slow tablet reports the first bit of the way, then nothing for longer than a swipe takes to rest.
  turns.ask(6);
  turns.stands(5, turned, stuck);
  vi.advanceTimersByTime(STUCK_MS - 1);
  turns.stands(6, turned, stuck);
  vi.runAllTimers();
  expect(turned).not.toHaveBeenCalled();
  expect(stuck).not.toHaveBeenCalled();
  expect(turns.shows(6)).toBe(true);
  // There: the next swipe back counts.
  turns.stands(5, turned, stuck);
  vi.advanceTimersByTime(RESTS_MS);
  expect(turned.mock.calls).toEqual([[5]]);
});

it("sends pages that got stuck on the way to the page asked for, unless a finger took them", () => {
  const turned = vi.fn();
  const stuck = vi.fn();
  const turns = pagerTurns(5);
  turns.ask(6);
  turns.stands(5, turned, stuck);
  vi.runAllTimers();
  expect(stuck.mock.calls).toEqual([[6]]);
  expect(turned).not.toHaveBeenCalled();
  turns.drag(true);
  turns.drag(false);
  turns.stands(4, turned, stuck);
  vi.runAllTimers();
  expect(turned.mock.calls).toEqual([[4]]);
});

it("hears the next swipe after a day on the page in sight was chosen", () => {
  const turned = vi.fn();
  const stuck = vi.fn();
  const turns = pagerTurns(5);
  turns.ask(5);
  turns.stands(6, turned, stuck);
  vi.runAllTimers();
  expect(turned.mock.calls).toEqual([[6]]);
  expect(stuck).not.toHaveBeenCalled();
});
