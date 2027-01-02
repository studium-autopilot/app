import { moduleColours, semesterOfDate, type Timetable } from "@studium-autopilot/core";
import type { Heute } from "../model/useHeute";
import { asPlanned, openWeek, startWeek, type WeekSource } from "../model/startWeek";
import type { Own } from "../model/useOwn";
import { buildRoad, type RoadInput } from "../world/buildRoad";
import type { Road } from "../world/roadModel";

type Measures = Pick<RoadInput, "calendar" | "today" | "minute" | "column" | "hour" | "pixel" | "codes">;

/**
 * The student's semester as published, worked out here and now: the answer is stored behind it. `own` is Heute's own timetable,
 * once the app has one: its hours give the weeks their depth and the courses their colours, so that nothing on the road changes
 * its place or its colour once more on the way to Heute.
 */
export function ownRoad(
  own: Own,
  source: Pick<WeekSource, "published" | "calendar">,
  measures: Measures,
  heute: Timetable | null,
): Road {
  const { catalog, profile, modules } = own;
  const { today } = measures;
  const week = { ...source, catalog, today };
  const common = { ...measures, catalog, modules };
  const known = heute ? { measure: heute, colours: moduleColours(heute, semesterOfDate(today)) } : {};
  // Once they say that the Variante is open, what only some have goes from the road as it will from Heute.
  const { timetable, ...possible } =
    own.open && own.unsaid ? openWeek(week, profile) : { timetable: startWeek(week, profile) };
  // Nothing is published, and what the semester holds hangs on the Variante: its places stay empty until that is said.
  if (own.open && timetable.series.length === 0 && modules.length === 0) return emptyRoad(own, measures);
  return buildRoad({ ...common, ...possible, ...known, timetable });
}

/**
 * The road as Heute will have it: what is off this week turns over from what was planned, and the next dates have their flags. Of
 * a semester the app knows nothing of yet the places stay: that is what the words over it speak of.
 */
export function heuteRoad(
  own: Pick<Own, "modules"> | null,
  { study, timetable, flags }: Pick<Heute, "timetable" | "flags"> & { study: Pick<Heute["study"], "catalog"> },
  measures: Measures,
): Road {
  const common = { ...measures, catalog: study.catalog, flags };
  const modules = own?.modules ?? [];
  if (timetable.series.length === 0 && modules.length === 0) return emptyRoad(common, common);
  return buildRoad({ ...common, timetable, modules, asPlanned: asPlanned(timetable) });
}

/** The same weeks with only the places of what will lie there. */
export const emptyRoad = ({ catalog }: Pick<Own, "catalog">, measures: Measures & Pick<RoadInput, "flags">): Road =>
  buildRoad({ ...measures, catalog, timetable: null, modules: [], sample: "empty" });
