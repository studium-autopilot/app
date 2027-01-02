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

import { olderPoNote, studyStartChoices } from "../settings/profileChoices";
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

describe("studyStartChoices", () => {
  it("lists six years, and six more at a time until the start it has to reach", () => {
    const ends = (reach?: string[]) => {
      const choices = studyStartChoices("2026-11-09", reach);
      return [choices[0], choices.at(-1), choices.length];
    };
    expect(ends()).toEqual(["SS 2027", "SS 2021", 13]);
    expect(ends(["WS 2024/25"])).toEqual(["SS 2027", "SS 2021", 13]);
    expect(ends(["WS 2020/21"])).toEqual(["SS 2027", "SS 2015", 25]);
    expect(ends(["WS 1999/00", "WS 2020/21"])).toEqual(["SS 2027", "SS 1997", 61]);
  });
});

describe("olderPoNote", () => {
  it("says for a start before every PO of the app that it has none for it, and which one it counts by", () => {
    expect(olderPoNote("bsc-informatik-po2021", "WS 2014/15")).toBe(
      "Für B.Sc. Informatik mit Studienbeginn WS 2014/15 hat die App keine Prüfungsordnung. Sie rechnet nach der PO 2021 (seit WS 2021/22). Gilt für dich eine ältere, können Module, ECTS, Note und Fristen abweichen.",
    );
    expect(olderPoNote("bsc-informatik-po2021", "WS 2021/22")).toBeNull();
    // A start under the older of two POs has its own, also where the student counts by the newer one.
    expect(olderPoNote("bsc-physik-po2022", "WS 2014/15")).toBeNull();
    expect(olderPoNote("bsc-physik-po2013", "SS 2013")).toContain("nach der PO 2013 (seit WS 2013/14)");
    // A PO whose first semester the app doesn't know, and a programme it doesn't have, claim nothing.
    expect(olderPoNote("bed-wiwi-po2015", "WS 1999/00")).toBeNull();
    expect(olderPoNote("other", "WS 1999/00")).toBeNull();
  });
});
