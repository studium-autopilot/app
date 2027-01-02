import { beforeEach, expect, it, vi } from "vitest";

const platform = vi.hoisted(() => ({ OS: "ios" }));
vi.mock("react-native", () => ({ Platform: platform }));
const expo = vi.hoisted(() => ({
  started: null as unknown,
  tap: undefined as ((response: unknown) => void) | undefined,
}));
vi.mock("expo-notifications", () => ({
  addNotificationResponseReceivedListener: (listener: (response: unknown) => void) => void (expo.tap = listener),
  getLastNotificationResponse: () => expo.started,
}));

const { openTappedNotifications } = await import("./expoNotifierTap");

const tapOn = (identifier: string, data: unknown, date = 1) => ({
  notification: { date, request: { identifier, content: { data } } },
});
const opened = () => {
  const routes: string[] = [];
  openTappedNotifications((route) => void routes.push(route));
  return routes;
};

beforeEach(() => {
  platform.OS = "ios";
  expo.started = null;
  expo.tap = undefined;
});

it("opens the page of the tap that started the app once, also when expo hands it over a second time", () => {
  expo.started = tapOn("a", { route: "/termine/a" });
  const routes = opened();
  expo.tap?.(expo.started);
  expect(routes).toEqual(["/termine/a"]);
});

it("opens each tap while the app runs, also the same reminder rung again", () => {
  const routes = opened();
  expo.tap?.(tapOn("a", { route: "/termine/a" }));
  expo.tap?.(tapOn("a", { route: "/termine/a" }, 2));
  expo.tap?.(tapOn("b", { route: "/aenderungen" }, 2));
  expect(routes).toEqual(["/termine/a", "/termine/a", "/aenderungen"]);
});

it("leaves the app as it was for a notification without a page of the app", () => {
  const routes = opened();
  for (const data of [null, {}, { route: 1 }, { route: "//example.org" }, { route: "https://example.org" }])
    expo.tap?.(tapOn("a", data));
  expect(routes).toEqual([]);
});

it("doesn't listen on Android, whose native part opens the page itself", () => {
  platform.OS = "android";
  opened();
  expect(expo.tap).toBeUndefined();
});
