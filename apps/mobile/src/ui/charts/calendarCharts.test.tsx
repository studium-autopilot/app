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
import { plannerDays } from "./plannerDays";
import { PlannerKey } from "./PlannerKey";
import { plannerNames, SemesterPlanner } from "./SemesterPlanner";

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

describe("the semester's sheet", () => {
  it("a date over several days stands on each, after what counts more", () => {
    const exam = entry("S100", "2027-01-28", { kind: "exam", last: "2027-01-30" });
    const days = plannerDays([entry("B180", "2027-01-29"), exam], "2026-10-01", "2027-03-31");
    expect([...days].map(([day, dates]) => [day, dates.map((date) => date.id)]).sort()).toEqual([
      ["2027-01-28", ["S100"]],
      ["2027-01-29", ["S100", "B180"]],
      ["2027-01-30", ["S100"]],
    ]);
    expect(plannerDays([exam], "2027-01-30", "2027-03-31").size).toBe(1);
  });

  it("a phone's key takes the lines it needs at large text: no height of its own, and nothing cut", () => {
    const key = renderUi(<PlannerKey />, { width: 360, fontScale: 1.6 });
    const row = key.findByType("View");
    expect(row.style.flexWrap).toBe("wrap");
    expect(row.style.height).toBeUndefined();
    expect(key.findAllByType("Text").every((text) => text.props.numberOfLines === undefined)).toBe(true);
  });

  it("a phone's key explains the dashed ground of an estimated period", () => {
    expect(renderUi(<PlannerKey />, { width: 360 }).text()).toContain("Geschätzt");
  });

  it("names a date over several days once, and again below what stood between", () => {
    const weeks = entry("ow", "2026-10-05", { kind: "uni", label: "Orientierungswochen", last: "2026-10-16" });
    const sheet = (entries: readonly MonthEntry[]) =>
      renderUi(
        <SemesterPlanner
          months={["2026-10-01", "2026-11-01", "2026-12-01", "2027-01-01", "2027-02-01", "2027-03-01"]}
          entries={entries}
          today="2026-11-16"
          phaseOn={() => null}
          onSelect={() => undefined}
          dayLabel={(day) => day}
          width={1300}
          row={24}
        />,
        { width: 1366 },
      )
        .text()
        .match(/Orientierungswochen/g);
    expect(sheet([weeks])).toHaveLength(1);
    expect(sheet([weeks, entry("S100", "2026-10-12")])).toHaveLength(2);
  });

  it("a day counts every date it doesn't draw, an optional one too", () => {
    const day = "2026-12-04";
    const talk = (id: string) => entry(id, day, { kind: "event" });
    const text = (entries: readonly MonthEntry[], width: number) =>
      renderUi(
        <SemesterPlanner
          months={["2026-10-01", "2026-11-01", "2026-12-01", "2027-01-01", "2027-02-01", "2027-03-01"]}
          entries={entries}
          today="2026-11-16"
          phaseOn={() => null}
          onSelect={() => undefined}
          dayLabel={(date) => date}
          width={width}
          row={24}
        />,
        { width },
      ).text();
    for (const width of [386, 1300]) {
      expect(text([entry("B290", day)], width)).not.toContain("+");
      expect(text([entry("B290", day), talk("a")], width)).toContain("+1");
      expect(text([talk("a"), talk("b"), talk("c")], width)).toContain("+2");
    }
  });

  it("a phone's day names a module only where its code can be read", () => {
    const two = [entry("B290", "2026-12-04"), entry("S100", "2026-12-04"), entry("B180", "2027-01-04")];
    const text = (fontScale: number) =>
      renderUi(
        <SemesterPlanner
          months={["2026-10-01", "2026-11-01", "2026-12-01", "2027-01-01", "2027-02-01", "2027-03-01"]}
          entries={two}
          today="2026-11-16"
          phaseOn={() => null}
          onSelect={() => undefined}
          dayLabel={(day) => day}
          width={386}
          row={19}
        />,
        { width: 402, fontScale },
      ).text();
    expect(text(1)).toContain("B290");
    // At the largest usual text size the code beside "+1" shrank to a third (simulator, 30.12.); a day of its own keeps it.
    expect(text(1.35)).not.toContain("B290");
    expect(text(1.35)).toContain("+1");
    expect(text(1.35)).toContain("B180");
  });

  it("an upright iPad's column still says that an exam period is estimated", () => {
    const width = 728;
    expect(plannerNames(width)).toBe(true);
    expect(plannerNames(377)).toBe(false);
    const text = renderUi(
      <SemesterPlanner
        months={["2026-10-01", "2026-11-01", "2026-12-01", "2027-01-01", "2027-02-01", "2027-03-01"]}
        entries={[entry("S100", "2027-01-29", { kind: "exam" })]}
        today="2026-11-16"
        phaseOn={(day) =>
          day >= "2027-01-29" && day <= "2027-02-12"
            ? { kind: "examPeriod", label: "Haupttermin", estimated: true }
            : null
        }
        onSelect={() => undefined}
        dayLabel={(day) => day}
        width={width}
        row={24}
      />,
      { width: 768 },
    ).text();
    // January's two free days and February's first two.
    expect(text.match(/\(geschätzt\)/g)).toHaveLength(2);
  });
});
