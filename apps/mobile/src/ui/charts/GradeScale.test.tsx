import { expect, it, vi } from "vitest";
import { renderUi, type UiNode } from "../testing/renderUi";

vi.mock("react-native", async () => (await import("../testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../testing/rnMocks")).rnMocks.expoSymbols);

import { GradeScale, Mark } from "./GradeScale";

/** From the lane's top: where a mark lies, its side's room less its own height. */
const LANE = 36;

it("keeps Zielnote and the mean still needed apart, however close their values", () => {
  const tree = renderUi(
    <GradeScale
      best={1}
      worst={4}
      ticks={[1, 2, 3, 4]}
      marks={[
        { value: 2, kind: "target" },
        { value: 1.96, kind: "needed" },
      ]}
      tickLabel={String}
      accessibilityLabel="Skala"
    />,
  );
  const lane = tree.all().find((node) => node.style.height === LANE)!;
  const [target, needed] = lane.children.slice(-2) as UiNode[];
  const tall = (node: UiNode) => {
    const { height, borderBottomWidth } = (node.children[0] as UiNode).style as Record<string, number>;
    return (height ?? 0) + (borderBottomWidth ?? 0);
  };
  const targetEnd = LANE - Number(target!.style.bottom);
  const neededStart = Number(needed!.style.top);
  expect(target!.style.justifyContent).toBe("flex-end");
  expect(needed!.style.justifyContent).toBe("flex-start");
  expect(neededStart).toBeGreaterThan(targetEnd);
  expect(neededStart + tall(needed!)).toBeLessThanOrEqual(LANE);
});

it("draws no two kinds of mark in the same shape", () => {
  const shape = (kind: "overall" | "part" | "target" | "needed") => {
    const { width, height, borderRadius, borderLeftColor } = renderUi(<Mark kind={kind} />).roots[0]!.style;
    const round = width === height && borderRadius !== undefined;
    return round ? `dot ${kind === "overall" ? "full" : "open"}` : borderLeftColor ? "triangle" : "line";
  };
  const shapes = (["overall", "part", "target", "needed"] as const).map(shape);
  expect(new Set(shapes).size).toBe(4);
});
