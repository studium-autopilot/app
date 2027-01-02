import type { GridItem } from "@studium-autopilot/core";
import { expect, it, vi } from "vitest";
import { cleanText, renderUi, textOf } from "../testing/renderUi";

vi.mock("react-native", async () => (await import("../testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../testing/rnMocks")).rnMocks.expoSymbols);

import { GridBox } from "./GridBox";

/** Android's own sizes at twice the text size (`FontScaleConverterFactory`): what it draws a height of so many points at. */
const ANDROID_TWICE = [
  [8, 16],
  [10, 20],
  [12, 24],
  [14, 26],
  [18, 30],
  [20, 34],
] as const;

function androidTwice(points: number): number {
  const next = ANDROID_TWICE.findIndex(([from]) => from >= points);
  const [from, low] = ANDROID_TWICE[next - 1]!;
  const [to, high] = ANDROID_TWICE[next]!;
  return low + ((points - from) / (to - from)) * (high - low);
}

const moved: GridItem = {
  seriesId: "makro",
  kind: "lecture",
  title: "Makro II",
  date: "2027-01-06",
  column: 2,
  startMinute: 615,
  endMinute: 705,
  blockStart: 600,
  blockEnd: 720,
  room: "HS 25",
  online: false,
  status: "changed",
  cancelReason: null,
  exception: true,
  colour: 2,
  placeholder: false,
  today: false,
  now: false,
  lane: 0,
  lanes: 1,
  aside: false,
  leaveRoom: false,
};

it("holds its last line whole on Android at twice the text size", () => {
  const height = 132;
  const box = renderUi(
    <GridBox
      item={moved}
      name="Makro II"
      top={0}
      left={0}
      width={59}
      height={height}
      named
      roomStyle="number"
      usual={{ room: "HS 10", startMinute: 615 }}
    />,
    { os: "android", fontScale: 2 },
  ).roots[0]!;
  const lines = box.children.filter((child) => typeof child !== "string");
  expect(lines.map((line) => cleanText(textOf(line)))).toEqual(["Makro", "II", "HS 25", "statt", "HS 10"]);
  const drawn = lines.reduce((sum, line) => sum + androidTwice(Number(line.style.lineHeight)), 0);
  expect(drawn + 2 * Number(box.style.paddingVertical)).toBeLessThanOrEqual(height);
});
