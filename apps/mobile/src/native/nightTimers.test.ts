import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { nightTimers, type TimerScope } from "./nightTimers";

vi.mock("react-native", () => ({ Platform: { OS: "android" } }));
vi.mock("expo", () => ({ requireOptionalNativeModule: () => null }));

type Timer = ReturnType<typeof setTimeout>;

/** A phone: React Native's timers fire only with `frame()`, the native wait whenever its time has come. */
function phone() {
  let now = 0;
  let ids = 0;
  const framed = new Map<Timer, { due: number; run(): void }>();
  const waits: { due: number; ring(): void }[] = [];
  const scope: TimerScope = {
    setTimeout: (run, ms = 0) => {
      const id = ++ids as unknown as Timer;
      framed.set(id, { due: now + ms, run: () => run() });
      return id;
    },
    clearTimeout: (id) => void (id !== undefined && framed.delete(id)),
  };
  const timers = nightTimers(
    scope,
    (ms) => new Promise((ring) => void waits.push({ due: now + ms, ring })),
    () => now,
  );
  const settle = () => new Promise<void>((resolve) => void setImmediate(resolve));
  return {
    scope,
    timers,
    waits,
    async pass(ms: number) {
      for (const until = now + ms; now < until; now++) {
        await settle();
        for (const wait of waits.splice(0)) {
          if (wait.due <= now) wait.ring();
          else waits.push(wait);
        }
      }
      await settle();
    },
    frame() {
      for (const [id, timer] of framed) if (timer.due <= now && framed.delete(id)) timer.run();
    },
  };
}

describe("timers in Android's background task", () => {
  it("fire in their order without frames while a run holds them, also one set before (bug: the run never ended)", async () => {
    const { scope, timers, pass } = phone();
    const fired: string[] = [];
    scope.setTimeout(() => fired.push("before the run"), 20);
    await pass(30);
    expect(fired).toEqual([]);
    const release = timers.hold();
    scope.setTimeout(() => fired.push("late"), 50);
    scope.setTimeout((word) => fired.push(String(word)), 10, "early");
    scope.setTimeout(() => scope.setTimeout(() => fired.push("set by another"), 5), 20);
    await pass(100);
    expect(fired).toEqual(["before the run", "early", "set by another", "late"]);
    release();
  });

  it("fire once, whichever comes first, and not at all once cleared", async () => {
    const { scope, timers, pass, frame } = phone();
    const fired: string[] = [];
    const release = timers.hold();
    scope.setTimeout(() => fired.push("native"), 5);
    await pass(10);
    frame();
    scope.setTimeout(() => fired.push("frame"), 5);
    release();
    await pass(10);
    expect(fired).toEqual(["native"]);
    frame();
    expect(fired).toEqual(["native", "frame"]);
    const again = timers.hold();
    const second = scope.setTimeout(() => fired.push("cleared"), 5);
    scope.clearTimeout(second);
    const last = { id: undefined as Timer | undefined };
    scope.setTimeout(() => scope.clearTimeout(last.id), 5);
    last.id = scope.setTimeout(() => fired.push("cleared by the one before"), 5);
    await pass(20);
    frame();
    again();
    expect(fired).toEqual(["native", "frame"]);
  });

  it("leave everything to React Native outside a run", async () => {
    const { scope, timers, waits, pass } = phone();
    scope.setTimeout(() => undefined, 5);
    await pass(10);
    expect(waits).toEqual([]);
    const first = timers.hold();
    const second = timers.hold();
    first();
    first();
    scope.setTimeout(() => undefined, 50);
    expect(waits.length).toBeGreaterThan(0);
    second();
    await pass(60);
    expect(waits).toEqual([]);
  });
});

it("finds the module and its wait under the names Kotlin gives them", () => {
  const kotlin = "android/src/main/java/io/github/pdotwalt/studiumautopilot/backgroundtime/BackgroundTimeModule.kt";
  const native = readFileSync(
    fileURLToPath(new URL(`../../modules/background-time/${kotlin}`, import.meta.url)),
    "utf8",
  );
  expect(native).toContain('Name("BackgroundTime")');
  expect(native).toContain('AsyncFunction("sleep")');
});
