import type { IsoDate } from "@studium-autopilot/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderUi } from "../../../ui/testing/renderUi";

vi.mock("react-native", async () => (await import("../../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-svg", async () => {
  const { Fragment, createElement } = await import("react");
  const drawn = ({ children }: { children?: React.ReactNode }) => createElement(Fragment, null, children);
  const names = ["Circle", "ClipPath", "Defs", "Ellipse", "G", "LinearGradient", "Path", "Rect", "Stop"];
  return { default: drawn, ...Object.fromEntries(names.map((name) => [name, drawn])) };
});
const lanterns = vi.hoisted(() => [] as number[]);
vi.mock("../river/art/Marks", async (original) => ({
  ...(await original<object>()),
  WrittenLantern: ({ x }: { x: number }) => {
    lanterns.push(x);
    return null;
  },
}));

import { clearSky, frameFor } from "../river/frame";
import type { River } from "../river/riverModel";
import { lightAt } from "../scene/light";
import { PanoramaScene } from "./PanoramaScene";

const river: River = {
  start: "2026-10-12" as IsoDate,
  days: 175,
  weeks: [{ monday: "2026-10-12" as IsoDate, kind: "lecture", month: 10 }],
  ahead: [],
  written: ["2027-01-30", "2027-01-30", "2027-02-02"] as IsoDate[],
};

describe("the sky", () => {
  it("has one colour as far as the words reach, the longest greeting in the largest text too", () => {
    for (const words of [80, 225, 300, 500]) {
      const frame = frameFor(357, river, words);
      expect(clearSky(frame) * frame.water).toBeGreaterThanOrEqual(words);
      expect(clearSky(frame)).toBeLessThan(1);
    }
  });
});

describe("PanoramaScene", () => {
  beforeEach(() => void lanterns.splice(0));

  it("stands one lantern for two exams of one day", () => {
    renderUi(
      <PanoramaScene
        river={river}
        frame={frameFor(357, river, 80)}
        sky={{
          sun: { altitude: 30, rising: true, hourAngle: 0 },
          moon: 0.5,
          light: lightAt({ altitude: 30, rising: true }),
        }}
        today={"2027-02-05" as IsoDate}
        looked={null}
        desk={{ books: [], cards: false, idle: true, working: false }}
        church={{ waiting: 0, minute: 600 }}
        stones={{ shown: 50, falling: [], onLanded: () => {} }}
        hill={null}
        done={false}
        inFront={false}
        still
      />,
    );
    expect(lanterns).toHaveLength(2);
  });
});
