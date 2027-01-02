import { describe, expect, it, vi } from "vitest";
import { press, renderUi } from "../../ui/testing/renderUi";

const reader = vi.hoisted(() => ({ on: false as boolean | null }));
vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));
vi.mock("./useScreenReader", () => ({ useScreenReader: () => reader.on }));
vi.mock("../model/useNow", () => ({ useNow: () => ({ today: "2026-11-16" }) }));
vi.mock("../../state/store", () => ({
  shallowEqual: Object.is,
  useSnapshotSelector: (read: (snapshot: unknown) => unknown) => read({ study: { profile: { programme: "other" } } }),
}));

import { Cover } from "./ArrivalCover";

const cover = (connected: boolean) =>
  renderUi(
    <Cover
      title="Willkommen, Lena."
      connected={connected}
      brings="Unterlagen, Stundenplan und Postfach"
      onEnd={() => undefined}
    />,
  );

describe("the end of the first start", () => {
  it("says what comes now: the first documents after a sign-in, else that the login can follow", () => {
    reader.on = false;
    expect(cover(true).text()).toContain("Unterlagen, Stundenplan und Postfach kommen gerade von der Uni.");
    expect(cover(false).text()).toContain("Den Uni-Login kannst du jederzeit nachholen.");
  });

  it("waits for a tap on Weiter where a screen reader speaks, and leaves by itself elsewhere", () => {
    reader.on = true;
    const weiter = cover(true)
      .findAllByRole("button")
      .find((node) => press(node));
    expect(weiter).toBeDefined();
    reader.on = false;
    expect(cover(true).findAllByRole("button")).toEqual([]);
  });
});
