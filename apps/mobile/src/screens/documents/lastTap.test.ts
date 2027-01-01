import { expect, it } from "vitest";
import { lastTap } from "./lastTap";

function taps() {
  let now = 0;
  return { ...lastTap(() => now), wait: (ms: number) => void (now += ms) };
}

it("opens a file tapped twice while it loads once, and loads it once", () => {
  const { loads, ended, opens, wait } = taps();
  expect(loads("skript")).toBe(true);
  wait(500);
  expect(loads("skript")).toBe(false);
  ended("skript");
  expect(opens("skript")).toBe(true);
  expect(loads("skript")).toBe(true);
});

it("opens only the file tapped last, and none the student waited 10 seconds for or opened another one over", () => {
  const { loads, opens, tapped, wait } = taps();
  loads("a");
  loads("b");
  expect([opens("a"), opens("b")]).toEqual([false, true]);
  loads("a");
  expect([opens("b"), opens("a")]).toEqual([false, true]);
  wait(10_001);
  expect(opens("a")).toBe(false);
  loads("a");
  tapped("c");
  expect([opens("a"), opens("c")]).toEqual([false, true]);
});
