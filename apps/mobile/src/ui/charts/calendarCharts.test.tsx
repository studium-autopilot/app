import { describe, expect, it, vi } from "vitest";
import { cleanText, renderUi, textOf, type UiNode } from "../testing/renderUi";

vi.mock("react-native", async () => (await import("../testing/rnMocks")).rnMocks.reactNative);
vi.mock("react-native-safe-area-context", async () => (await import("../testing/rnMocks")).rnMocks.safeArea);
vi.mock("expo-symbols", async () => (await import("../testing/rnMocks")).rnMocks.expoSymbols);

import { lanesIn } from "./LaneRows";
import { MonthGrid, monthGridHeight } from "./MonthGrid";
import type { MonthEntry } from "./monthLanes";
import type { DayPhase } from "./monthPhases";
import { PhaseGround } from "./PhaseGround";

const entry = (id: string, day: string, patch: Partial<MonthEntry> = {}): MonthEntry => ({
  id,
  kind: "deadline",
  label: `Abgabe ${id}`,
  code: id,
  first: day,
  last: day,
  ...patch,
});
const month = (entries: readonly MonthEntry[], options: { width?: number; fontScale?: number } = {}) =>
  renderUi(
    <MonthGrid
      year={2026}
      month={11}
      today="2026-11-02"
      selected="2026-11-02"
      entries={entries}
      onSelect={() => undefined}
      dayLabel={(day) => day}
      phaseOn={() => null}
      width={options.width ?? 360}
    />,
    options,
  );

describe("MonthGrid on a phone", () => {
  const codes = [entry("S100", "2026-11-18"), entry("B180", "2026-11-18")];
  const talk = entry("talk", "2026-11-18", { kind: "event" });
  const diamonds = (entries: readonly MonthEntry[]) =>
    month(entries)
      .all()
      .filter((node) => JSON.stringify(node.style.transform ?? "").includes("rotate")).length;

  it("still marks an optional date beside two codes, and counts it in the rest of a fuller day", () => {
    expect(diamonds(codes)).toBe(0);
    expect(diamonds([...codes, talk])).toBe(1);
    const cell = month([...codes, entry("E210", "2026-11-18"), talk]).findByLabel("2026-11-18");
    expect(cleanText(textOf(cell))).toContain("+3");
  });

  it("tells two long codes apart that begin alike", () => {
    const text = month([entry("Gesch_BE_AM_H1", "2026-11-18"), entry("Gesch_BE_AM_H2", "2026-11-19")]).text();
    expect(text).toMatch(/G….*H1/);
    expect(text).toMatch(/G….*H2/);
  });

  it("draws an exam nobody has published yet in a dashed frame, not solid", () => {
    const chip = (patch: Partial<MonthEntry>) =>
      month([entry("S100", "2026-11-18", { kind: "exam", ...patch })])
        .all()
        .filter((node) => node.style.borderStyle === "dashed").length;
    expect(chip({})).toBe(0);
    expect(chip({ unsure: true })).toBe(1);
  });

  it("gives an estimated phase another ground than a published one", () => {
    const ground = (kind: DayPhase["kind"], estimated: boolean) =>
      JSON.stringify(
        renderUi(<PhaseGround phase={{ kind, label: "", estimated }} />)
          .all()
          .map((node) => node.style),
      );
    expect(ground("examPeriod", true)).not.toBe(ground("examPeriod", false));
    expect(ground("lectureFree", true)).not.toBe(ground("lectureFree", false));
  });

  it("keeps its low cells at any width: they have no room for titles", () => {
    expect(month(codes, { width: 640 }).text()).not.toContain("Abgabe");
  });

  it("grows the number's line with large text, and the grid with it", () => {
    const number = (fontScale: number) =>
      (month([], { fontScale }).findByLabel("2026-11-18").children[0] as UiNode).style.height;
    expect(number(1)).toBe(30);
    expect(number(2)).toBeGreaterThanOrEqual(38);
    expect(monthGridHeight(2026, 11, 2)).toBeGreaterThan(monthGridHeight(2026, 11, 1));
  });
});

it("counts a deadline's frame in a canvas' cell: four framed lines don't stand in 80 points", () => {
  const four = ["a", "b", "c", "d"].map((id) => entry(id, "2026-11-18", { label: "Blatt" }));
  const lanes = (height: number) => lanesIn("2026-11-16", four, { cell: 140, height, fontScale: 1 });
  expect(
    lanes(80)
      .rows.flat()
      .some((piece) => piece.kind === "more"),
  ).toBe(true);
  expect(
    lanes(90)
      .rows.flat()
      .some((piece) => piece.kind === "more"),
  ).toBe(false);
});

it('names a busy day\'s dates in one line each where two lines left it nothing but "+2"', () => {
  const names = ["Hausaufgabe 2: Buchungssätze und Konten", "Bewerbungsfrist Stipendium der Stiftung"];
  const two = names.map((label, i) => entry(`d${i}`, "2026-11-18", { label }));
  // A week of a six-week month on an 11-inch iPad.
  const low = lanesIn("2026-11-16", two, { cell: 140, height: 70, fontScale: 1 });
  expect(low.lines).toBe(1);
  expect(low.rows.flat().filter((piece) => piece.kind === "entry")).toHaveLength(2);
  expect(low.rows.flat().some((piece) => piece.kind === "more")).toBe(false);
  expect(lanesIn("2026-11-16", two, { cell: 140, height: 120, fontScale: 1 }).lines).toBe(2);
});

it("a week too low for a name in two lines at large text gives it one, so no line stands cut in half", () => {
  const long = [entry("a", "2026-11-18", { label: "Abgabe Hausarbeit" })];
  const at = (height: number) => lanesIn("2026-11-16", long, { cell: 140, height, fontScale: 1.6 });
  expect(at(60)).toMatchObject({ lines: 2 });
  expect(at(48)).toMatchObject({ lines: 1 });
  expect(
    at(48)
      .rows.flat()
      .filter((piece) => piece.kind === "entry"),
  ).toHaveLength(1);
  // The lowest canvas an iPad has, over six weeks.
  const grid = renderUi(
    <MonthGrid
      year={2026}
      month={8}
      today="2026-08-03"
      selected="2026-08-03"
      entries={[entry("a", "2026-08-19", { label: "Abgabe Hausarbeit" })]}
      onSelect={() => undefined}
      dayLabel={(day) => day}
      phaseOn={() => null}
      width={980}
      height={560}
    />,
    { width: 1366, fontScale: 1.6 },
  );
  const name = grid.findAllByType("Text").find((text) => cleanText(textOf(text)).startsWith("Abgabe"));
  expect(name?.props.numberOfLines).toBe(1);
});
