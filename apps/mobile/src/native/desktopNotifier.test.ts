import { afterEach, expect, it, vi } from "vitest";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "../state/appStore";
import type { DesktopBridge, DesktopNotification, DesktopReminder } from "./desktopBridge";
import { createDesktopDeps } from "./desktopDeps";

const DAY = 24 * 3_600_000;
/** Monday 9 November 2026, 10:00 in Berlin. */
const T0 = Date.UTC(2026, 10, 9, 9, 0);

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
  vi.unstubAllGlobals();
});

/** The Windows app's store with the demo signed in; `plan` and `shown` are what the main process got. */
async function onWindows() {
  const env = createTestEnvironment();
  const page = { now: T0, front: true };
  vi.stubGlobal("document", { hasFocus: () => page.front });
  const plan: DesktopReminder[] = [];
  const shown: DesktopNotification[] = [];
  const bridge = {
    uni: { onAnswered: () => () => undefined },
    background: { started: false, onShown: () => () => undefined },
    notifications: {
      replace: async (next) => void plan.splice(0, plan.length, ...next),
      present: async (notification) => void shown.push(notification),
      takeOpened: async () => null,
      onOpened: () => () => undefined,
    } satisfies DesktopBridge["notifications"],
  } as unknown as DesktopBridge;
  const web = env.deps({ now: () => page.now });
  const { notifier, windowInFront } = createDesktopDeps(web, bridge);
  const store = createAppStore({ ...web, notifier, ...(windowInFront ? { windowInFront } : {}), autoRefresh: false });
  stores.push(store);
  await store.ready;
  await store.actions.account.saveUniLogin("demo", "egal");
  await store.actions.account.refresh();
  return { store, page, plan, shown };
}

it("hands the main process the phones' plan, and an empty one once the switch is off", async () => {
  const { store, plan } = await onWindows();
  expect(store.getSnapshot().connections.notifications).toBe("on");
  expect(plan.length).toBeGreaterThan(0);
  for (const reminder of plan) {
    expect(Object.keys(reminder).sort()).toEqual(["at", "body", "id", "route", "title"]);
    expect(reminder.at).toBeGreaterThan(T0);
    expect(reminder.route).toMatch(/^\/termine\/[^/?#\s]+$/);
  }
  await store.actions.settings.setNotifications(false);
  expect(plan).toEqual([]);
});

it("tells new documents while the window isn't in front, and not while the student looks at it", async () => {
  const { store, page, shown } = await onWindows();
  const news = () => shown.filter((notification) => notification.route === "/unterlagen/neu");
  const weekLater = async (front: boolean) => {
    page.now += 7 * DAY;
    page.front = front;
    await store.actions.account.refresh();
  };
  expect(news()).toEqual([]);
  await weekLater(true);
  expect(news()).toEqual([]);
  await weekLater(false);
  expect(news()).toHaveLength(1);
});
