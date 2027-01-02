import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { hiddenStart } from "./hiddenStart";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

function started(background: boolean) {
  const calls: string[] = [];
  const start = hiddenStart(background, {
    show: () => void calls.push("show"),
    tellPage: () => void calls.push("tell"),
    quit: () => void calls.push("quit"),
    startAgain: (route) => void calls.push(`again at ${route}`),
  });
  return { calls, start };
}

it("quits after the refresh without ever showing a window", () => {
  const { calls, start } = started(true);
  expect(start.hidden()).toBe(true);
  start.done();
  expect(calls).toEqual(["quit"]);
  vi.runAllTimers();
  expect(calls).toEqual(["quit"]);
});

it("shows the window at once when the student opens the app meanwhile, and stays", () => {
  const { calls, start } = started(true);
  start.open(null);
  expect(start.hidden()).toBe(false);
  start.done();
  vi.runAllTimers();
  expect(calls).toEqual(["tell", "show"]);
});

it("starts again when the student opens the app while it is quitting", () => {
  const { calls, start } = started(true);
  start.done();
  start.open("/termine/a");
  expect(calls).toEqual(["quit", "again at /termine/a"]);
});

it("starts again, too, when the app the student closed is still quitting", () => {
  const { calls, start } = started(false);
  start.ending();
  start.open(null);
  expect(calls).toEqual(["again at null"]);
});

it("ends a refresh that hangs, and never an app the student started", () => {
  const hung = started(true);
  const own = started(false);
  own.start.done();
  vi.advanceTimersByTime(10 * 60_000);
  expect(hung.calls).toEqual(["quit"]);
  expect(own.calls).toEqual([]);
});
