import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ScheduledNotification } from "./notifier";

interface Request {
  identifier: string;
  content: { title: string; body: string; data?: Record<string, unknown> };
}

/** iOS as the app meets it: what is pending, how often the app spoke to it, what it never answers, and when it ends the app. */
const ios = vi.hoisted(() => ({
  pending: new Map<string, { identifier: string; content: { title: string; body: string } }>(),
  calls: [] as string[],
  /** After each change: how many of the reminders both plans share are pending. */
  fewest: Infinity,
  shared: [] as string[],
  most: 0,
  unanswered: new Set<string>(),
  refused: new Set<string>(),
  silentList: false,
  /** The app ends after this many calls that change something: nothing later arrives. */
  endsAfter: Infinity,
}));
const never = () => new Promise<never>(() => undefined);
const change = (name: string, run: () => void): boolean => {
  if (ios.calls.length >= ios.endsAfter) return false;
  ios.calls.push(name);
  run();
  ios.fewest = Math.min(ios.fewest, ios.shared.filter((id) => ios.pending.has(id)).length);
  ios.most = Math.max(ios.most, ios.pending.size);
  return true;
};
vi.mock("expo-notifications", () => ({
  SchedulableTriggerInputTypes: { DATE: "date" },
  setNotificationHandler: () => undefined,
  getAllScheduledNotificationsAsync: async () => (ios.silentList ? never() : [...ios.pending.values()]),
  cancelAllScheduledNotificationsAsync: async () =>
    change("remove all", () => ios.pending.clear()) ? undefined : never(),
  cancelScheduledNotificationAsync: async (id: string) =>
    change(`remove ${id}`, () => void ios.pending.delete(id)) ? undefined : never(),
  scheduleNotificationAsync: async (request: Request) => {
    const id = request.identifier;
    if (ios.unanswered.has(id)) return never();
    if (ios.refused.has(id)) throw new Error(`refused ${id}`);
    return change(`add ${id}`, () => void ios.pending.set(id, request)) ? id : never();
  },
}));

const { createExpoNotifier } = await import("./expoNotifier");

const reminder = (id: string, more: Partial<ScheduledNotification> = {}): ScheduledNotification => ({
  id,
  at: 1_000_000,
  title: "Frist morgen",
  body: `${id} morgen, 12:00`,
  target: { channel: "dates", route: `/termine/${id}` },
  ...more,
});
const plan = (...ids: string[]) => ids.map((id) => reminder(id));
const pending = () => [...ios.pending.keys()].sort();
const numbered = (count: number, from = 0) =>
  Array.from({ length: count }, (_, i) => `n${String(from + i).padStart(3, "0")}`);

/** Plans until the app is done or nothing can move any more. */
async function replan(list: readonly ScheduledNotification[], notifier = createExpoNotifier()): Promise<string> {
  const outcome = { is: "waiting" };
  notifier.replaceScheduled(list).then(
    () => (outcome.is = "done"),
    () => (outcome.is = "failed"),
  );
  await vi.advanceTimersByTimeAsync(60_000);
  return outcome.is;
}
/** What the student has before the next plan, set through the app itself. */
async function given(list: readonly ScheduledNotification[]): Promise<void> {
  expect(await replan(list)).toBe("done");
  ios.calls.length = 0;
  ios.most = ios.pending.size;
  ios.fewest = Infinity;
}

beforeEach(() => {
  vi.useFakeTimers();
  ios.pending.clear();
  ios.calls.length = 0;
  Object.assign(ios, { fewest: Infinity, shared: [], most: 0, silentList: false, endsAfter: Infinity });
  ios.unanswered.clear();
  ios.refused.clear();
});
afterEach(() => void vi.useRealTimers());

describe("a new plan of the reminders on iPhone and iPad", () => {
  it("leaves the student every reminder both plans share, wherever iOS ends the app", async () => {
    const shared = ["a", "b", "c"];
    for (let calls = 0; calls <= 8; calls++) {
      ios.pending.clear();
      ios.endsAfter = Infinity;
      await given(plan(...shared, "old"));
      Object.assign(ios, { shared, fewest: Infinity, endsAfter: calls });
      await replan([...plan("a", "b"), reminder("c", { body: "c heute, 12:00" }), reminder("new")]);
      expect(pending(), `after ${calls} calls`).toEqual(expect.arrayContaining(shared));
      if (ios.calls.length) expect(ios.fewest).toBe(3);
    }
  });

  it("doesn't touch an entry that stays, adds and changes first, and removes last", async () => {
    await given(plan("a", "b", "c", "old"));
    expect(
      await replan([
        reminder("a"),
        reminder("b", { at: 2_000_000 }),
        reminder("c", { title: "Frist heute" }),
        reminder("new"),
      ]),
    ).toBe("done");
    expect(ios.calls).toEqual(["add b", "add c", "add new", "remove old"]);
    expect(pending()).toEqual(["a", "b", "c", "new"]);
  });

  it("isn't held up by a reminder iOS never answers, and the next plan brings it", async () => {
    await given(plan("old"));
    ios.unanswered.add("b");
    const notifier = createExpoNotifier();
    expect(await replan(plan("a", "b", "c"), notifier)).toBe("failed");
    expect(pending()).toEqual(["a", "c"]);
    ios.unanswered.clear();
    expect(await replan(plan("a", "b", "c"), notifier)).toBe("done");
    expect(pending()).toEqual(["a", "b", "c"]);
  });

  it("isn't held up by a reminder iOS refuses, and says so", async () => {
    ios.refused.add("a");
    expect(await replan(plan("a", "b"))).toBe("failed");
    expect(pending()).toEqual(["b"]);
  });

  it("never goes over iOS's 64, and makes room only with what is no longer planned", async () => {
    await given(plan(...numbered(64)));
    ios.shared = numbered(60, 4);
    expect(await replan(plan(...numbered(64, 4)))).toBe("done");
    expect(pending()).toEqual(numbered(64, 4));
    expect(ios.most).toBe(64);
    expect(ios.fewest).toBe(60);
  });

  it("changes nothing while iOS doesn't say what is pending, and the next plan does", async () => {
    await given(plan("a", "old"));
    ios.silentList = true;
    const notifier = createExpoNotifier();
    expect(await replan(plan("a", "b"), notifier)).toBe("failed");
    expect(pending()).toEqual(["a", "old"]);
    ios.silentList = false;
    expect(await replan(plan("a", "b"), notifier)).toBe("done");
    expect(pending()).toEqual(["a", "b"]);
  });

  it("replaces a reminder an earlier version of the app planned, which doesn't say when it rings", async () => {
    ios.pending.set("a", { identifier: "a", content: { title: "Frist morgen", body: "a morgen, 12:00" } });
    expect(await replan(plan("a"))).toBe("done");
    expect(ios.calls).toEqual(["add a"]);
  });

  it("clears everything at once when the student switches reminders off, whatever iOS says is pending", async () => {
    await given(plan("a", "b"));
    ios.silentList = true;
    expect(await replan([])).toBe("done");
    expect(pending()).toEqual([]);
  });
});
