import type { EctsSummary, IsoDate, OverallGrade } from "@studium-autopilot/core";
import { describe, expect, it, vi } from "vitest";
import { renderUi, testEnv } from "../../../ui/testing/renderUi";

vi.mock("react-native", async () => (await import("../../../ui/testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../../../ui/testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../../../ui/testing/rnMocks")).rnMocks.expoSymbols);
vi.mock("expo-haptics", async () => (await import("../../../ui/testing/rnMocks")).rnMocks.expoHaptics);
vi.mock("expo-router", async () => (await import("../../../ui/testing/rnMocks")).rnMocks.expoRouter);
vi.mock("expo-router/react-navigation", () => ({ useHeaderHeight: () => 0 }));
vi.mock("expo-font", () => ({ useFonts: () => [true, null] }));
vi.mock("react-native-svg", () => ({ default: () => null, Path: () => null, G: () => null, Circle: () => null }));

import { bundledCatalog } from "@studium-autopilot/core";
import { deskView } from "../desk/deskModel";
import { castleHillShapes, castleShapes } from "../front/castleShapes";
import { frontShapes } from "../front/frontShapes";
import { willowShapes } from "../front/willowShapes";
import { hillView } from "../hill/hillModel";
import { hillShapes } from "../hill/landShapes";
import { walkShapes } from "../hill/walkShapes";
import { rowTo, TOWER_WIDTH } from "../front/houses";
import { frameFor } from "../river/frame";
import type { River } from "../river/riverModel";
import { lightAt } from "../scene/light";
import { numbersOf } from "./numberModel";
import { PanoramaHead } from "./PanoramaHead";
import { placesIn, placesOfWillows } from "./places";
import { Ports } from "./Ports";

const river: River = { start: "2026-10-12" as IsoDate, days: 175, weeks: [], ahead: [], written: [] };
const ects = { earned: 51, total: 180, complete: false } as EctsSummary;
const grade = (value: number | null, missing: string[] = []): OverallGrade => ({
  grade: value,
  groups: [],
  invalid: [],
  missing,
});
const { grades } = bundledCatalog();
const desk = deskView({
  plan: { today: [{ minutes: 155 }], spent: 0 } as unknown as Parameters<typeof deskView>[0]["plan"],
  cards: 13,
  unloaded: false,
  asks: false,
  cardsOnly: false,
});

describe("placesIn", () => {
  it("stands the tower, the church and the hill apart from each other, at every width", () => {
    for (const width of [304, 357, 424, 600, 704, 796, 912, 992]) {
      const { front, church, hill } = placesIn(frameFor(width, river, 80));
      // The church stands from 6 to 152, and the way uphill begins at 20.
      expect(front.left + TOWER_WIDTH * front.s, `tower at ${width}`).toBeLessThan(church.left + 6 * church.s);
      expect(church.left + 152 * church.s, `church at ${width}`).toBeLessThanOrEqual(hill.left + 20 * hill.s);
      expect(hill.left + 187 * hill.s).toBeCloseTo(width, 6);
    }
  });
});

describe("the houses", () => {
  it("leave the church free, whose stones are the credits, at every width", () => {
    for (const width of [304, 343, 357, 424, 600, 704, 796, 912, 992, 1280]) {
      const { front, church } = placesIn(frameFor(width, river, 80));
      const [from, to] = [6, 150].map((x) => (church.left + x * church.s - front.left) / front.s) as [number, number];
      const before = rowTo((front.width - front.left) / front.s, [from, to]).filter(
        ({ x, w }) => x + w > from + 1 && x < to,
      );
      expect(before.length, `houses at ${width}`).toBeGreaterThan(0);
      // Its lowest windows begin 8 over its foot.
      const sill = front.ground - church.ground + 8 * church.s;
      for (const { h, top } of before) expect((h + top) * front.s, `at ${width}`).toBeLessThanOrEqual(sill);
    }
  });
});

describe("the picture", () => {
  it("has no broken path at any width, a page out of sight's too", () => {
    const light = lightAt({ altitude: 40, rising: true });
    for (const width of [0, 1, 357, 912]) {
      const frame = frameFor(width, river, 80);
      const places = placesIn(frame);
      const shapes = [
        ...castleHillShapes(places.castle, light, 6),
        ...castleShapes(places.castle, light, 6),
        ...frontShapes(places.front, light, 6, places.church),
        ...placesOfWillows(width > 600).flatMap((spot, i) => willowShapes(places.front, light, 6, `willow${i}`, spot)),
        ...hillShapes(places.hill, light, 6),
        ...walkShapes(places.hill, light, { here: 90, goal: 120, reached: false, month: 6 }),
      ];
      for (const { key, d } of shapes) expect(d, `${key} at ${width}`).not.toMatch(/NaN|undefined|Infinity/);
    }
  });
});

describe("numbersOf", () => {
  const said = (...args: Parameters<typeof numbersOf>) =>
    numbersOf(...args).map(({ title, line, goal }) => [title.replaceAll("\u00a0", " "), line, goal]);

  it("says time, credits and grade, each with what it is", () => {
    expect(said(desk, ects, hillView(grade(2.16), 2, grades))).toEqual([
      ["2 Std. 35 Min.", "heute lernen", null],
      ["51 ECTS", "von 180", null],
      ["2,16", "Gesamtnote", "Ziel 2,0"],
    ]);
  });

  it("says what is missing for a grade, or the goal under it", () => {
    expect(said(desk, ects, hillView(grade(null), 2, grades))[2]).toEqual(["noch keine Note", "Ziel 2,0", null]);
    expect(said(desk, ects, hillView(grade(null, ["J1"]), 2, grades))[2]?.[1]).toBe("1 Note fehlt");
  });

  it("is the cards alone for a programme the app doesn't have", () => {
    const [only, ...rest] = numbersOf(desk, null, null);
    expect(rest).toEqual([]);
    expect(only?.href).toBe("/karteikarten");
  });
});

describe("PanoramaHead", () => {
  const head = (name: string, width = 377) =>
    renderUi(
      <PanoramaHead
        minute={9 * 60}
        name={name}
        width={width}
        lines={["Montag, 16. November", "Woche 6 von 16"]}
        ink="#000"
        onHeight={() => {}}
      />,
      { width: 393, height: 852, fontScale: 1 },
    );

  it("reads a long name as one sentence, its lines under each other", () => {
    const said = head("Maria Johanna Katharina").findByLabel("Guten Morgen, Maria Johanna Katharina");
    expect(said.props["accessibilityRole"]).toBe("header");
  });

  it("opens the search Studium's magnifier opens", () => {
    (head("Anna").findByLabel("Suchen").props["onPress"] as () => void)();
    expect(testEnv.pushed).toEqual(["/studium/suche"]);
  });

  it("lets a finger through to the river everywhere but on the magnifier", () => {
    const views = head("Anna").findAllByType("View");
    expect(views[0]?.style.pointerEvents).toBe("box-none");
  });
});

describe("Ports", () => {
  const port = {
    key: "a",
    entry: null,
    kind: null,
    when: "in 9 Tagen",
    what: "Feedback: Abgabe Übungsblatt 4",
    date: "Mi 25.11. · 23:59",
    near: false,
  };
  const row = (width: number, flat: boolean) =>
    renderUi(<Ports ports={[port]} inset={16} stacked={false} flat={flat} onOpen={() => {}} />, {
      width,
      height: 800,
      fontScale: 1,
    });
  const texts = (width: number, flat: boolean) => row(width, flat).findAllByType("Text");

  it("never cuts a date or its time for the long title between them", () => {
    expect(texts(1280, true).map(({ style }) => style.flexShrink)).toEqual([0, 1, 0]);
  });

  it("gives a date beside another the width of its words, which `flex` would hide from iOS and Android", () => {
    const shown = row(1280, true);
    const words = shown.findAllByType("View").filter(({ style }) => style.alignItems === "baseline");
    expect(words).toHaveLength(1);
    for (const { style } of [...shown.findAllByType("Pressable"), ...words]) {
      expect(style).toMatchObject({ flexGrow: 1, flexShrink: 1, flexBasis: "auto" });
      expect(style).not.toHaveProperty("flex");
    }
  });

  it("keeps the tails of a date's letters in Windows' typeface", () => {
    for (const flat of [false, true]) {
      const when = texts(flat ? 1280 : 393, flat)[0]?.style;
      // Ascent and descent of Segoe UI, 1.33 em.
      expect(when?.lineHeight).toBeGreaterThanOrEqual(Number(when?.fontSize) * 1.33);
    }
  });
});
