import { describe, expect, it, vi } from "vitest";
import { cleanText, renderUi, textOf } from "../../ui/testing/renderUi";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));
vi.mock("../model/useNow", () => ({ useNow: () => ({ today: "2026-11-16" }) }));
vi.mock("../../native/desktopPlatform", () => ({ desktopScreens: () => false }));
// A profile that names no programme: a first start before the pick, or a student from before the choice existed.
vi.mock("../../state/store", () => ({
  useSnapshotSelector: <T,>(select: (s: { study: { profile: object } }) => T) => select({ study: { profile: {} } }),
}));

import { ProgrammeStep } from "./OnboardingProgrammeSteps";

const missing = { picked: false, onPick: vi.fn(), name: "", onName: vi.fn() };

function pickedRows(unanswered: boolean): string[] {
  const tree = renderUi(<ProgrammeStep onPicked={vi.fn()} missing={missing} unanswered={unanswered} />);
  return tree
    .findAllByRole("button")
    .filter((node) => (node.props.accessibilityState as { selected?: boolean } | undefined)?.selected)
    .map((node) => cleanText(textOf(node)));
}

describe("ProgrammeStep", () => {
  it("marks no programme before the first start's pick, and EcoBA for a student whose profile names none", () => {
    expect(pickedRows(true)).toEqual([]);
    expect(pickedRows(false)).toEqual(["B.Sc. Economics and Business Administration"]);
  });
});
