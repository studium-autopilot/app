import { expect, it, vi } from "vitest";

const expo = vi.hoisted(() => ({ calls: [] as string[], list: () => Promise.resolve([] as unknown[]) }));
vi.mock("expo-notifications", () => ({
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
