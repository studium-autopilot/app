import { describe, expect, it, vi } from "vitest";
import { cleanText, renderUi, textOf } from "../../../ui/testing/renderUi";

vi.mock("react-native", async () => (await import("../../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));
vi.mock("../../model/useNow", () => ({ useNow: () => ({ today: "2026-11-17", now: { minute: 660 }, ms: 0 }) }));
vi.mock("../../../state/store", async () => {
  const { inputAt } = await import("./testing/dayStates");
  const { study, timetable } = inputAt("2026-11-17", 660);
  return {
    shallowEqual: Object.is,
    useSnapshotSelector: (select: (s: unknown) => unknown) => select({ study, timetable, courseGroups: [] }),
  };
});
vi.mock("../../shell/navShell", () => ({ useFiveTabs: () => null }));

import { DISPLAY_FONT } from "../../../ui/tokens";
import { PlakatDay } from "./plakat/PlakatDay";
import { Serif } from "./Serif";
import { dayStates } from "./testing/dayStates";
import { WandtafelDay } from "./wandtafel/WandtafelDay";
import { ZifferblattDay } from "./zifferblatt/ZifferblattDay";

/** Ascent and descent of Vollkorn LF Medium (its `hhea` table), in shares of its size. */
const VOLLKORN = 0.952 + 0.441;
const MOST = 1.5;

const num = (value: unknown) => (typeof value === "number" ? value : 0);
/** What iOS has for the first line's letters: the line and the padding over it, at the size they are drawn. */
const roomOf = (style: Record<string, unknown>, scale: number) =>
  num(style["lineHeight"]) * scale + num(style["paddingTop"]);

describe.each([1, 1.35, 3.1])("the serif at text size x%s", (fontScale) => {
  const scale = Math.min(fontScale, MOST);

  it.each(Object.entries({ PlakatDay, ZifferblattDay, WandtafelDay }))(
    "is cut off nowhere on an iPhone (%s)",
    (_name, Design) => {
      const cut: string[] = [];
      let seen = 0;
      for (const [name, day] of Object.entries(dayStates())) {
        const tree = renderUi(
          <Design day={day} greeting={null} name="Anna" semester={["3. FS"]} week={null} onField={() => undefined} />,
          { width: 402, height: 874, fontScale },
        );
        for (const node of tree.findAllByType("Text")) {
          if (node.style.fontFamily !== DISPLAY_FONT) continue;
          seen++;
          const needs = num(node.style.fontSize) * VOLLKORN * scale;
          if (roomOf(node.style as Record<string, unknown>, scale) < needs - 0.5)
            cut.push(`${name}: ${cleanText(textOf(node))}`);
        }
      }
      expect(seen).toBeGreaterThan(50);
      expect(cut).toEqual([]);
    },
  );

  it.each([false, true])("takes no more room on the page than its own leading (wraps: %s)", (wraps) => {
    const tree = renderUi(
      <Serif size={100} leading={1} wraps={wraps}>
        90
      </Serif>,
      { fontScale },
    );
    const [node] = tree.findAllByType("Text");
    const style = node?.style as Record<string, unknown>;
    expect(roomOf(style, scale) + 2 * num(style["marginVertical"])).toBeCloseTo(100 * scale);
  });
});
