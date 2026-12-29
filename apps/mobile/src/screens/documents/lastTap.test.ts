import { expect, it } from "vitest";
import { lastTap } from "./lastTap";

function taps() {
  let now = 0;
  return { ...lastTap(() => now), wait: (ms: number) => void (now += ms) };
}

it("opens a file tapped twice while it loads once, and loads it once", () => {
  const { tapped, ended, wait } = taps();
  expect(tapped("skript")).toBe(true);
  wait(500);
  expect(tapped("skript")).toBe(false);
  expect(ended("skript")).toBe(true);
  expect(tapped("skript")).toBe(true);
});

it("opens only the file tapped last, and none the student waited 10 seconds for or opened another one over", () => {
  const { tapped, ended, opened, wait } = taps();
  tapped("a");
  tapped("b");
  expect([ended("a"), ended("b")]).toEqual([false, true]);
  tapped("a");
  tapped("b");
  tapped("a");
  expect([ended("b"), ended("a")]).toEqual([false, true]);
  tapped("a");
  wait(10_001);
  expect(ended("a")).toBe(false);
  tapped("a");
  opened();
  expect(ended("a")).toBe(false);
});
