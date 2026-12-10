import { beforeEach, describe, expect, it, vi } from "vitest";
import { defineBackgroundRefresh, registerBackgroundRefresh } from "./backgroundTask";

// Node has neither module: a fake task manager and background-task module that keep what the app asked of them.
const ios = vi.hoisted(() => ({
  defined: new Map<string, () => Promise<unknown>>(),
  registered: new Map<string, { minimumInterval?: number }>(),
  status: 2,
  expire: [] as (() => void)[],
  removed: 0,
}));

vi.mock("expo-task-manager", () => ({
  isTaskDefined: (name: string) => ios.defined.has(name),
  defineTask: (name: string, run: () => Promise<unknown>) => void ios.defined.set(name, run),
  isTaskRegisteredAsync: async (name: string) => ios.registered.has(name),
}));

vi.mock("expo-background-task", () => ({
  BackgroundTaskStatus: { Restricted: 1, Available: 2 },
  BackgroundTaskResult: { Success: 1, Failed: 2 },
  getStatusAsync: async () => ios.status,
  registerTaskAsync: async (name: string, options: { minimumInterval?: number }) => void ios.registered.set(name, options),
  addExpirationListener: (listener: () => void) => {
    ios.expire.push(listener);
    return { remove: () => void ios.removed++ };
  },
}));

// React Native's platform and headless-task registry, as Android or iOS has them.
const rn = vi.hoisted(() => ({ os: "ios", headless: new Map<string, () => (data: unknown) => Promise<void>>() }));
vi.mock("react-native", () => ({
  Platform: {
    get OS() {
      return rn.os;
    },
  },
  AppRegistry: {
    registerHeadlessTask: (key: string, provider: () => (data: unknown) => Promise<void>) => void rn.headless.set(key, provider),
  },
}));

const SUCCESS = 1;
const FAILED = 2;

beforeEach(() => {
  ios.defined.clear();
  ios.registered.clear();
  ios.status = 2;
  ios.expire = [];
  ios.removed = 0;
  rn.os = "ios";
  rn.headless.clear();
});

/** What iOS does when it runs the task: calls the one defined task. */
function runTask(): Promise<unknown> {
  const [task] = [...ios.defined.values()];
  if (!task) throw new Error("no task defined");
  return task();
}

describe("defineBackgroundRefresh", () => {
  it("defines the task once, so a second import of the entry keeps the first", async () => {
    const first = vi.fn(async () => undefined);
    const second = vi.fn(async () => undefined);
    defineBackgroundRefresh(first);
    defineBackgroundRefresh(second);
    expect(ios.defined.size).toBe(1);
    await runTask();
    expect(first).toHaveBeenCalledOnce();
    expect(second).not.toHaveBeenCalled();
  });

  it("reports success, and aborts the refresh when iOS ends the task early", async () => {
    const refresh = vi.fn(async (expired: AbortSignal) => {
      expect(expired.aborted).toBe(false);
      ios.expire.forEach((listener) => listener());
      expect(expired.aborted).toBe(true);
    });
    defineBackgroundRefresh(refresh);
    expect(await runTask()).toBe(SUCCESS);
    expect(refresh).toHaveBeenCalledOnce();
    expect(ios.removed).toBe(1);
  });

  it("reports a failed refresh as failed and still stops listening for the expiry", async () => {
    defineBackgroundRefresh(async () => {
      throw new Error("offline");
    });
    expect(await runTask()).toBe(FAILED);
    expect(ios.removed).toBe(1);
  });
});

describe("the headless task that keeps Android's timers running during a run", () => {
  it("lasts until expo-task-manager ends it, so the budget and the throttles' waits fire in the background", async () => {
    rn.os = "android";
    defineBackgroundRefresh(async () => undefined);
    const task = rn.headless.get("expo-task-manager");
    if (!task) throw new Error("no headless task registered");
    const state = await Promise.race([
      task()({}).then(() => "ended"),
      new Promise((resolve) => setTimeout(() => resolve("running"), 50)),
    ]);
    expect(state).toBe("running");
  });

  it("is not registered on iOS", () => {
    defineBackgroundRefresh(async () => undefined);
    expect(rn.headless.size).toBe(0);
  });
});

describe("registerBackgroundRefresh", () => {
  it("registers the task once, at most once an hour", async () => {
    expect(await registerBackgroundRefresh()).toBe(true);
    expect([...ios.registered.values()]).toEqual([{ minimumInterval: 60 }]);
    ios.registered.forEach((_, name) => ios.registered.set(name, { minimumInterval: 1 }));
    expect(await registerBackgroundRefresh()).toBe(true);
    // Already registered: the options iOS has stay.
    expect([...ios.registered.values()]).toEqual([{ minimumInterval: 1 }]);
  });

  it("registers nothing where background tasks are restricted (the simulator)", async () => {
    ios.status = 1;
    expect(await registerBackgroundRefresh()).toBe(false);
    expect(ios.registered.size).toBe(0);
  });

  it("registers under the name of the defined task", async () => {
    defineBackgroundRefresh(async () => undefined);
    await registerBackgroundRefresh();
    expect([...ios.registered.keys()]).toEqual([...ios.defined.keys()]);
  });
});
