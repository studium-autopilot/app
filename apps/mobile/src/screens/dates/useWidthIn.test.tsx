import { useState } from "react";
import type { LayoutChangeEvent } from "react-native";
import { expect, it, vi } from "vitest";
import { renderUi } from "../../ui/testing/renderUi";

vi.mock("react-native", async () => (await import("../../ui/testing/rnMocks")).rnMocks.reactNative);

import { useWidthIn } from "./useWidthIn";

const laidOut = (width: number) => ({ nativeEvent: { layout: { width } } }) as LayoutChangeEvent;

/** The widths of each drawing, with what happens after it. */
function widths(...after: ((onLayout: (e: LayoutChangeEvent) => void, show: (layout: string) => void) => void)[]) {
  const seen: number[] = [];
  function Probe() {
    const [layout, show] = useState("month");
    const { width, onLayout } = useWidthIn(layout);
    after[seen.push(width) - 1]?.(onLayout, show);
    return null;
  }
  renderUi(<Probe />);
  return seen;
}

it("draws nothing at the width of the layout before: the semester opened as narrow as the month beside its day", () => {
  const seen = widths(
    (onLayout) => onLayout(laidOut(960)),
    (_, show) => show("semester"),
    (onLayout) => onLayout(laidOut(1320)),
  );
  expect(seen).toEqual([0, 960, 0, 1320]);
});

it("follows the window, and takes a rounded width for the same one", () => {
  const seen = widths(
    (onLayout) => onLayout(laidOut(960.4)),
    (onLayout) => onLayout(laidOut(960)),
    (onLayout) => onLayout(laidOut(700)),
  );
  expect(seen.slice(0, 2)).toEqual([0, 960.4]);
  expect(seen.at(-1)).toBe(700);
  expect(seen).not.toContain(960);
});
