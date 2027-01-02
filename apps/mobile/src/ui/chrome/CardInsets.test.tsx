import { createElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderUi } from "../testing/renderUi";

const CARD = { top: 0, bottom: 34, left: 0, right: 0 };
const nav = vi.hoisted(() => ({ routes: [] as { key: string }[], key: "" }));

vi.mock("react-native", async () => (await import("../testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => {
  const { safeArea } = (await import("../testing/rnMocks")).rnMocks;
  const { Provider } = safeArea.SafeAreaInsetsContext;
  return {
    ...safeArea,
    SafeAreaProvider: ({ children }: { children: ReactNode }) => createElement(Provider, { value: CARD }, children),
  };
});
vi.mock("expo-symbols", async () => (await import("../testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({
  useRoute: () => ({ key: nav.key }),
  useNavigation: () => ({ getState: () => ({ routes: nav.routes }) }),
}));

import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Txt } from "../primitives/Text";
import { CardInsets } from "./CardInsets";

function Top() {
  return <Txt>{`top ${useSafeAreaInsets().top}`}</Txt>;
}
const top = (key: string, os: "ios" | "android" | "web") => {
  nav.routes = [{ key: "pages" }, { key: "mail-neu" }, { key: "pages-over-it" }];
  nav.key = key;
  return renderUi(
    <CardInsets>
      <Top />
    </CardInsets>,
    { os },
  ).text();
};

describe("the safe area of the pages", () => {
  it("is the card's own where a tapped notification opens them over a mail or a learning round on iOS", () => {
    expect(top("pages-over-it", "ios")).toBe("top 0");
  });

  it("stays the screen's for the app's first pages, and everywhere on Android and in the Windows app", () => {
    const screen = top("pages", "ios");
    expect(screen).not.toBe("top 0");
    expect(top("pages-over-it", "android")).toBe(screen);
    expect(top("pages-over-it", "web")).toBe(screen);
  });
});
