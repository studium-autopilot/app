import { weekGrid, withShortCodes, type GridItem, type IsoDate, type WeekGrid } from "@studium-autopilot/core";
import {
  boxNeed,
  crowdedScale,
  drawnBox,
  hourAxis,
  place,
  roomStyleFor,
  scaleHeight,
  twinsOf,
} from "../../../../ui/charts/pure";
import { moduleShort } from "../../../model/moduleNames";
import type { RoadInput } from "./buildRoad";
import { lanes } from "./lanes";
import type { RoadBox } from "./roadModel";
import { SAMPLE_HOURS } from "./sample";
import { tilesOf } from "./weekTiles";

/** A week of lanes needs no room for hours: this many columns deep. */
const LANE_DEPTH = 2.3;

/** How a week of the ground is laid out: exactly as Heute's grid lays it out, so that it can become that grid. */
export function layoutOf(now: WeekGrid | null, input: RoadInput, measure: WeekGrid | null) {
  const { catalog, column, hour, timetable, calendar, today, minute, modules } = input;
  const nameOf = (item: GridItem) => (item.moduleCode ? moduleShort(catalog, item.moduleCode) : item.title);
  const style = roomStyleFor(column);
  const named = !input.codes;
  const measured = measure && withShortCodes(measure, catalog);
  if (input.sample || !now || !timetable || !measured || measured.items.length === 0) {
    const height = modules.length > 0 && !input.sample ? LANE_DEPTH * column : SAMPLE_HOURS * hour;
    return {
      height,
      hours: SAMPLE_HOURS,
      boxed: modules.length > 0 || input.sample !== undefined,
      dated: modules.length === 0 || input.sample !== undefined,
      boxes: () => lanes(modules, column * 5, height),
    };
  }
  const axis = hourAxis(measured.endMinute / 60 - 1, named, 1).width;
  const twins = twinsOf(measured.items);
  const needed = (items: readonly GridItem[], width: number) => boxNeed(items, width, nameOf, named, twins, style, 1);
  const scale = crowdedScale(measured, column, hour, axis, needed, named ? 1 : undefined, 1);
  const height = scaleHeight(scale) + 5;
  const draw = (week: WeekGrid): RoadBox[] => {
    const grid = withShortCodes(week, catalog);
    return place(grid, column, scale, axis, 1)
      .filter((drawn) => drawnBox(drawn).items.every((item) => item.column < 5))
      .flatMap((drawn) =>
        tilesOf(drawn, {
          ...{ nameOf, named, style, axis, twins: twinsOf(grid.items), pixel: input.pixel },
          ...{ colours: input.colours, maybe: input.maybe, today: grid.days.includes(today) ? today : null },
        }),
      );
  };
  const both = (grid: WeekGrid, monday: IsoDate): RoadBox[] => {
    const boxes = draw(grid);
    if (!input.asPlanned) return boxes;
    const before = new Map(
      draw(weekGrid(input.asPlanned, calendar, monday, { date: today, minute })).map((box) => [box.of, box]),
    );
    return boxes.map((box) => {
      const planned = box.look === "change" || box.changed ? before.get(box.of) : undefined;
      return planned ? { ...box, planned } : box;
    });
  };
  return {
    height,
    hours: scale.hours.length,
    boxed: true,
    dated: true,
    boxes: (monday: IsoDate, grid: WeekGrid | null) =>
      both(grid ?? weekGrid(timetable, calendar, monday, { date: today, minute }), monday),
  };
}
