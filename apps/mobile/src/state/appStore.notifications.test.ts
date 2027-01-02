/** The store when the system answers "may the app send notifications" late or never (`services/notificationAnswer.ts`). */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTestEnvironment, type TestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreDeps, type AppStoreHandle } from "./appStore";

/** Monday 9 November 2026, 10:00 in Berlin. */
const T0 = Date.UTC(2026, 10, 9, 9, 0);
const MINUTE = 60_000;
const REAL_LIMIT_MS = 4000;

const stores: AppStoreHandle[] = [];
beforeEach(() => void vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }));
afterEach(async () => {
  try {
    while (stores.length) await passing(stores.pop()?.close() ?? Promise.resolve());
  } finally {
    vi.useRealTimers();
  }
});

function open(env: TestEnvironment, deps: Partial<AppStoreDeps> = {}, now = T0): AppStoreHandle {
  const store = createAppStore({ ...env.deps({ now: () => now }), autoRefresh: false, ...deps });
  stores.push(store);
  return store;
}

/**
 * Lets time pass until `work` is done, a minute at most: what waits longer waits for the system. That minute is over in a moment,
 * so the database and the files, which take real time, get some of it before this gives up.
 */
async function passing<T>(work: Promise<T>): Promise<T> {
  let done = false;
  const end = () => void (done = true);
  work.then(end, end);
  const start = performance.now();
  for (let passed = 0; !done;) {
    await new Promise((resolve) => setImmediate(resolve));
    if (done) break;
    if (passed < MINUTE) {
      passed += 100;
      await vi.advanceTimersByTimeAsync(100);
    } else if (performance.now() - start > REAL_LIMIT_MS) throw new Error("still waiting after a minute");
  }
  return work;
}

/** The late work after an answer runs beside everything else. */
const settle = () => passing(new Promise((resolve) => setTimeout(resolve, 1000)));

const EXAM = { title: "Klausur Statistik", category: "exam", start: "2026-11-30", startMinute: 600 } as const;
const state = (store: AppStoreHandle) => store.getSnapshot().connections.notifications;

/** A student past the first start with one exam ahead, on a phone that has answered `permission`; the app is closed again. */
async function install(permission: "granted" | "undetermined"): Promise<TestEnvironment> {
  const env = createTestEnvironment();
  if (permission === "granted") env.notifications.answer("granted");
  const store = open(env, { inForeground: () => false });
  await passing(store.actions.study.completeOnboarding({ studyStart: "WS 2025/26", track: "open" }));
  await passing(store.actions.study.addOwnEvent(EXAM));
  await passing(store.actions.account.refresh());
  await passing(store.close());
  stores.splice(stores.indexOf(store), 1);
  env.notifications.scheduled.length = 0;
  return env;
}

describe("a launch the system doesn't answer", () => {
  it("shows the first screen, and claims neither on nor off until the answer comes", async () => {
    const env = await install("granted");
    env.notifications.fallSilent();
    const store = open(env);
    // No time passes: the launch doesn't even wait a moment.
    await store.ready;
    expect(store.getSnapshot()).toMatchObject({ ready: true, onboarded: true });
    expect(state(store)).toBe("unknown");
    await settle();
    await settle();
    await settle();
    expect(state(store)).toBe("unknown");
    env.notifications.answer("granted");
    await settle();
    expect(state(store)).toBe("on");
  });

  it("shows a refusal that comes late, and plans nothing", async () => {
    const env = await install("granted");
    env.notifications.fallSilent();
    const store = open(env);
    await store.ready;
    await passing(store.actions.account.refresh());
    env.notifications.answer("denied");
    await settle();
    expect(state(store)).toBe("denied");
    expect(env.notifications.scheduled).toEqual([]);
    expect(env.notifications.requests()).toBe(0);
  });

  it("asks again when the app comes back to the front", async () => {
    const env = await install("granted");
    env.notifications.fallSilent();
    const lost = { ...env.notifications.notifier };
    let answers = false;
    const store = open(env, {
      notifier: { ...lost, permission: () => (answers ? Promise.resolve("granted") : new Promise(() => undefined)) },
    });
    await store.ready;
    answers = true;
    await passing(store.foreground());
    await settle();
    expect(state(store)).toBe("on");
  });

  it("knows the student's own switch without asking", async () => {
    const env = await install("granted");
    const first = open(env);
    await passing(first.actions.settings.setNotifications(false));
    await passing(first.close());
    stores.pop();
    env.notifications.fallSilent();
    const store = open(env);
    await store.ready;
    expect(state(store)).toBe("off");
  });
});

describe("a refresh the system doesn't answer", () => {
  it("ends, lets the next one run, and plans the reminders once the answer comes, with the dates as they are then", async () => {
    const env = await install("granted");
    env.notifications.fallSilent();
    const store = open(env);
    await store.ready;
    const runs = () => store.getSnapshot().connections.refreshRuns.length;
    const before = runs();
    await passing(store.actions.account.refresh());
    await passing(store.actions.account.refresh());
    expect(runs()).toBe(before + 2);
    expect(env.notifications.scheduled).toEqual([]);
    await passing(store.actions.study.addOwnEvent({ ...EXAM, title: "Klausur Mikro", start: "2026-12-07" }));
    env.notifications.answer("granted");
    await settle();
    const ids = env.notifications.scheduled.map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(env.notifications.scheduled.filter((n) => n.title.includes("Prüfung")).length).toBeGreaterThan(0);
    // The plan of a refresh that had its answer at once is the same one.
    await passing(store.actions.account.refresh());
    expect(env.notifications.scheduled.map((n) => n.id)).toEqual(ids);
  });

  it("plans nothing late for a student who switched them off meanwhile", async () => {
    const env = await install("granted");
    env.notifications.fallSilent();
    const store = open(env);
    await store.ready;
    await passing(store.actions.account.refresh());
    await passing(store.actions.settings.setNotifications(false));
    env.notifications.answer("granted");
    await settle();
    expect(state(store)).toBe("off");
    expect(env.notifications.scheduled).toEqual([]);
  });

  it("doesn't hold a background round, whether the answer or the question is open", async () => {
    for (const permission of ["granted", "undetermined"] as const) {
      const env = await install(permission);
      if (permission === "granted") env.notifications.fallSilent();
      env.notifications.leaveQuestionOpen();
      const store = open(env, { inForeground: () => false }, T0 + 120 * MINUTE);
      await store.ready;
      await passing(store.backgroundRefresh());
      expect(store.getSnapshot().connections.refreshRuns[0]?.kind).toBe("background");
      // Nobody sees a question the background asks.
      expect(env.notifications.requests()).toBe(0);
    }
  });
});

describe("the system's own question", () => {
  it("holds no refresh while it stands, is asked once, and its answer plans the reminders", async () => {
    const env = await install("undetermined");
    env.notifications.leaveQuestionOpen();
    const store = open(env);
    await store.ready;
    await passing(store.actions.account.refresh());
    await passing(store.actions.account.refresh());
    await settle();
    expect(env.notifications.requests()).toBe(1);
    expect(state(store)).toBe("undetermined");
    env.notifications.tap("granted");
    await settle();
    expect(state(store)).toBe("on");
    expect(env.notifications.scheduled.length).toBeGreaterThan(0);
  });

  it("comes only once the app lets it", async () => {
    const env = await install("undetermined");
    let lifted: () => void = () => undefined;
    const cover = new Promise<void>((resolve) => (lifted = resolve));
    const store = open(env, { questionMayCome: () => cover });
    await store.ready;
    await passing(store.actions.account.refresh());
    await settle();
    expect(env.notifications.requests()).toBe(0);
    lifted();
    await settle();
    expect(env.notifications.requests()).toBe(1);
  });

  it("follows a tap on the switch in Einstellungen, also when the system is silent at first", async () => {
    const env = await install("undetermined");
    env.notifications.fallSilent();
    const store = open(env);
    await store.ready;
    await passing(store.actions.settings.setNotifications(true));
    expect(state(store)).toBe("unknown");
    env.notifications.answer("undetermined");
    await settle();
    expect(env.notifications.requests()).toBe(1);
    expect(state(store)).toBe("on");
  });
});

describe("Android's permission for reminders on time", () => {
  const withPermission = (env: TestEnvironment, allowed: { now: boolean }) => {
    const { notifier } = env.deps({ now: () => T0 });
    return { notifier: { ...notifier, punctual: { allowed: async () => allowed.now, open: async () => undefined } } };
  };

  it("plans the reminders anew at the next start after it was taken back, and when the student allows it", async () => {
    const env = await install("granted");
    const allowed = { now: false };
    const store = open(env, withPermission(env, allowed));
    await passing(store.ready);
    await settle();
    expect(store.getSnapshot().connections.punctualReminders).toBe(false);
    expect(env.notifications.scheduled.length).toBeGreaterThan(0);

    env.notifications.scheduled.length = 0;
    await passing(store.foreground());
    await settle();
    expect(env.notifications.scheduled).toEqual([]);

    allowed.now = true;
    await passing(store.foreground());
    await settle();
    expect(store.getSnapshot().connections.punctualReminders).toBe(true);
    expect(env.notifications.scheduled.length).toBeGreaterThan(0);
  });

  it("leaves them off while the student has switched notifications off", async () => {
    const env = await install("granted");
    const off = open(env);
    await passing(off.actions.settings.setNotifications(false));
    await passing(off.close());
    stores.splice(stores.indexOf(off), 1);
    const store = open(env, withPermission(env, { now: true }));
    await passing(store.ready);
    await settle();
    expect(env.notifications.scheduled).toEqual([]);
  });
});
