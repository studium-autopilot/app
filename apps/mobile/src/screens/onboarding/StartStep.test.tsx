import { describe, expect, it, vi } from "vitest";
import { cleanText, renderUi } from "../../ui/testing/renderUi";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));
vi.mock("../model/useNow", () => ({ useNow: () => ({ today: "2026-11-16" }) }));
vi.mock("../../native/desktopPlatform", () => ({ desktopScreens: () => false }));
vi.mock("../../state/store", () => ({
  useSnapshotSelector: <T,>(select: (s: { study: { profile: object } }) => T) =>
    select({ study: { profile: { programme: "bsc-informatik-po2021", track: "open", leaveSemesters: [] } } }),
}));

import { StartStep } from "./OnboardingProgrammeSteps";

const shown = (value: string | null, leave?: string[]) => {
  const tree = renderUi(<StartStep value={value} {...(leave ? { leave } : {})} onChange={vi.fn()} />);
  const radios = tree.findAllByRole("radio");
  const chosen = radios.filter((node) => (node.props.accessibilityState as { selected?: boolean }).selected);
  return { text: cleanText(tree.text()), rows: radios.length, chosen: chosen.length };
};

describe("StartStep", () => {
  it("keeps the short list for a recent start, without a word about its PO", () => {
    const { text, rows, chosen } = shown("WS 2024/25");
    expect([rows, chosen]).toEqual([13, 1]);
    expect(text).toContain("Jetzt im 5. Fachsemester");
    expect(text).not.toContain("keine Prüfungsordnung");
  });

  it("shows a start of long ago chosen, with its Fachsemester and that the app has no PO for it", () => {
    const { text, rows, chosen } = shown("WS 2014/15", ["SS 2018"]);
    expect([rows, chosen]).toEqual([37, 1]);
    expect(text).toContain("Jetzt im 24. Fachsemester");
    expect(text).toContain("Für B.Sc. Informatik mit Studienbeginn WS 2014/15 hat die App keine Prüfungsordnung.");
  });

  it("claims nothing before a start is chosen", () => {
    const { text, chosen } = shown(null);
    expect(chosen).toBe(0);
    expect(text).not.toContain("Fachsemester");
  });
});
