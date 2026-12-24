import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { holdInFront } from "./coverHold";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  vi.stubGlobal("requestAnimationFrame", (run: () => void) => setTimeout(run, 16));
  vi.stubGlobal("cancelAnimationFrame", (id: number) => clearTimeout(id));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function app(currentState = "active") {
  let heard: (state: string) => void = () => undefined;
  return {
    currentState,
    addEventListener: (_: "change", listener: (state: string) => void) => {
      heard = listener;
      return { remove: () => void (heard = () => undefined) };
    },
    turns: (state: string) => heard(state),
  };
}

it("counts the arrival's time only while the app is in front, and anew after something of the system's stood over it", () => {
  const phone = app();
  const lift = vi.fn();
  holdInFront(phone, 2200, lift);
  vi.advanceTimersByTime(1500);
  phone.turns("inactive");
  vi.advanceTimersByTime(60_000);
  expect(lift).not.toHaveBeenCalled();
  phone.turns("active");
  vi.advanceTimersByTime(2200);
  expect(lift).not.toHaveBeenCalled();
  vi.advanceTimersByTime(40);
  expect(lift).toHaveBeenCalledTimes(1);
});

it("starts when the app comes to the front, once, and never after it was called off", () => {
  const phone = app("inactive");
  const lift = vi.fn();
  const stop = holdInFront(phone, 100, lift);
  vi.advanceTimersByTime(1000);
  expect(lift).not.toHaveBeenCalled();
  phone.turns("active");
  phone.turns("active");
  stop();
  vi.advanceTimersByTime(1000);
  expect(lift).not.toHaveBeenCalled();
});
