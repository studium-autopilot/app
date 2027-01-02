import { beforeEach, expect, it, vi } from "vitest";

/** The platform's side: the task as it was defined, and who hears that its time is up. */
const system = vi.hoisted(() => ({
  task: null as (() => Promise<unknown>) | null,
  listeners: new Set<() => void>(),
  appRefresh: false,
}));
vi.mock("expo-background-task", () => ({
  BackgroundTaskResult: { Success: 1, Failed: 2 },
  addExpirationListener: (listener: () => void) => {
    system.listeners.add(listener);
    return { remove: () => system.listeners.delete(listener) };
  },
}));
vi.mock("expo-task-manager", () => ({
  isTaskDefined: () => system.task !== null,
  defineTask: (_: string, task: () => Promise<unknown>) => void (system.task = task),
}));
vi.mock("react-native", () => ({ Platform: { OS: "ios" } }));
vi.mock("../native/backgroundTime", () => ({ inAppRefresh: () => system.appRefresh }));

const { defineBackgroundRefresh } = await import("./backgroundTask");

beforeEach(() => {
  system.task = null;
  system.listeners.clear();
});

it.each([true, false])("stops the running refresh when iOS ends the task early (app refresh: %s)", async (short) => {
  system.appRefresh = short;
  const runs: boolean[] = [];
  let stopped = false;
  defineBackgroundRefresh(
    (expired, inAppRefresh) =>
      new Promise((resolve) => {
        runs.push(inAppRefresh);
        // As a download does: it goes on until the signal ends it.
        expired.addEventListener("abort", () => {
          stopped = true;
          resolve();
        });
      }),
  );
  const run = system.task?.();
  expect([runs, stopped, system.listeners.size]).toEqual([[short], false, 1]);
  for (const listener of system.listeners) listener();
  expect(await run).toBe(1);
  expect([stopped, system.listeners.size]).toEqual([true, 0]);
});

it.each(["ends", "fails"])("holds Android's timers as long as a run lasts, also when it %s", async (how) => {
  let held = 0;
  const timers = { hold: () => (held++, () => void held--) };
  defineBackgroundRefresh(async () => {
    expect(held).toBe(1);
    if (how === "fails") throw new Error("no network");
  }, timers);
  expect(held).toBe(0);
  expect(await system.task?.()).toBe(how === "ends" ? 1 : 2);
  expect(held).toBe(0);
});
