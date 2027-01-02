import { describe, expect, it, vi } from "vitest";
import { renderUi } from "../../../ui/testing/renderUi";

vi.mock("react-native", async () => (await import("../../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-svg", async () => {
  const { Fragment, createElement } = await import("react");
  const drawn = ({ children }: { children?: React.ReactNode }) => createElement(Fragment, null, children);
  const names = ["Circle", "ClipPath", "Defs", "Ellipse", "G", "LinearGradient", "Path", "Rect", "Stop"];
  return { default: drawn, ...Object.fromEntries(names.map((name) => [name, drawn])) };
});

import { layersOf, type Move, type Shape } from "./drawing";
import { Layers } from "./Layers";
import { lightAt, litHeight } from "./light";

const arm: Move = { kind: "arm", x: 40, y: 60 };
const shape = (key: string, move?: Move): Shape => ({ key, d: "M0 0", ...(move ? { move } : {}) });

describe("Layers", () => {
  it("gives a moving part a view as large as its drawing, so it turns about its own point in a taller picture", () => {
    const frame = { width: 300, height: 180, s: 1, ground: 180, left: 0 };
    const [layer] = renderUi(<Layers frame={frame} shapes={[shape("arm", arm)]} moving />).findAllByType(
      "Animated.View",
    );
    expect(layer?.style).toMatchObject({ width: 300, height: 180 });
    expect(layer?.style.bottom).toBeUndefined();
    expect(layer?.style.transform).toMatchObject({ 0: { translateX: 40 - 150 }, 1: { translateY: 60 - 90 } });
  });
});

describe("layersOf", () => {
  it("keeps the parts of one thing together and a second of its kind apart", () => {
    const layers = layersOf([shape("a", arm), shape("b", { ...arm }), shape("c", { ...arm, x: 90 }), shape("d")]);
    expect(layers.map(({ shapes }) => shapes.map(({ key }) => key).join(""))).toEqual(["ab", "c", "d"]);
  });
});

describe("the light", () => {
  it("is the same over and under the heights it stops changing at", () => {
    const { paint: _noon, ...noon } = lightAt({ altitude: 60, rising: true });
    const { paint: _night, ...night } = lightAt({ altitude: -50, rising: false });
    expect(lightAt({ altitude: litHeight(60), rising: true })).toMatchObject(noon);
    expect(lightAt({ altitude: litHeight(-50), rising: false })).toMatchObject(night);
    expect(litHeight(3)).toBe(3);
  });
});
