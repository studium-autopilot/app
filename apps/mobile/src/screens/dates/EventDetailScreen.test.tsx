import { createElement } from "react";
import { expect, it, vi } from "vitest";
import { renderUi } from "../../ui/testing/renderUi";
vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => {
  const { hostComponent, rnMocks } = await import("../../ui/testing/rnMocks");
  return { ...rnMocks.expoRouter, Redirect: hostComponent("Redirect") };
});
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));
vi.mock("../../state/store", () => ({
  shallowEqual: Object.is,
  useActions: () => ({}),
  useSnapshotSelector: <T,>(select: (s: unknown) => T) =>
    select({
      study: { events: [{ id: "own:klausur", category: "exam" }], eventStates: [] },
      interests: { groupDepartments: new Map() },
    }),
}));
vi.mock("../model/useNow", () => ({ useNow: () => ({ today: "2026-11-16", ms: 0 }) }));
vi.mock("./datesModel", async (original) => ({
  ...(await original<object>()),
  examsModel: () => ({}),
  listsExam: () => true,
}));

import { EventDetailScreen } from "./EventDetailScreen";

it("a notification's exam opens its row on Prüfungen with the way back in its head, also over a half-written mail", () => {
  const page = renderUi(createElement(EventDetailScreen), { params: { id: "own:klausur" } });
  expect(page.all().find((node) => node.type === "Redirect")?.props.href).toBe(
    "/pruefungen?pruefung=own%3Aklausur&von=link",
  );
});
