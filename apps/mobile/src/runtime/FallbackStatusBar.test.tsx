import { beforeEach, expect, it, vi } from "vitest";
import { renderUi } from "../ui/testing/renderUi";

const set: string[] = [];

vi.mock("react-native", async () => (await import("../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("expo-status-bar", () => ({
  StatusBar: ({ style }: { style: string }) => {
    set.push(style);
    return null;
  },
}));

import { FallbackStatusBar } from "./FallbackStatusBar";

beforeEach(() => void (set.length = 0));

it("leaves Android's one status bar to the screens, whose light style on the dark stage it would overwrite", () => {
  renderUi(<FallbackStatusBar scheme="light" />, { os: "android" });
  expect(set).toEqual([]);
});

it("gives iOS the style for where no screen is asked", () => {
  renderUi(<FallbackStatusBar scheme="light" />, { os: "ios" });
  renderUi(<FallbackStatusBar scheme="dark" />, { os: "ios" });
  expect(set).toEqual(["dark", "light"]);
});
