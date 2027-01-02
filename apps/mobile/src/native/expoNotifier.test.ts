import { expect, it, vi } from "vitest";

const expo = vi.hoisted(() => ({
  calls: [] as string[],
  list: () => Promise.resolve([] as unknown[]),
  contents: [] as unknown[],
}));
vi.mock("expo-notifications", () => ({
  SchedulableTriggerInputTypes: { DATE: "date" },
  cancelAllScheduledNotificationsAsync: async () => undefined,
  scheduleNotificationAsync: async ({ content }: { content: unknown }) => void expo.contents.push(content),
  setNotificationHandler: () => undefined,
  getAllScheduledNotificationsAsync: () => (expo.calls.push("list"), expo.list()),
  getPermissionsAsync: async () => (expo.calls.push("permission"), { status: "granted" }),
}));

const { createExpoNotifier } = await import("./expoNotifier");

it("asks for the permission only once iOS answers at all, as that call holds up every other Expo module", async () => {
  let answer: (list: unknown[]) => void = () => undefined;
  expo.list = () => new Promise((resolve) => (answer = resolve));
  const permission = createExpoNotifier().permission();
  await new Promise((resolve) => setImmediate(resolve));
  expect(expo.calls).toEqual(["list"]);
  answer([]);
  expect(await permission).toBe("granted");
  expect(expo.calls).toEqual(["list", "permission"]);
});

it("sends with each notification the page a tap opens", async () => {
  const notifier = createExpoNotifier();
  const text = { title: "Abgabe 3 in B110", body: "morgen, 12:00" };
  await notifier.replaceScheduled([{ id: "a", at: 1, ...text, target: { channel: "dates", route: "/termine/a" } }]);
  await notifier.present({ ...text, target: { channel: "documents", route: "/unterlagen/neu" } });
  expect(expo.contents).toEqual([
    { ...text, data: { route: "/termine/a" } },
    { ...text, data: { route: "/unterlagen/neu" } },
  ]);
});
