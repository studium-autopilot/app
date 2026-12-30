/**
 * Which demo a launch asks for (`saDemo`): the normal one, which App Review and the screenshots see, or one of the web harness's
 * scenarios on top of it: the worst case's longest texts (`worst.ts`), the edge case's rarer states (`edge/`) or the real-size
 * course (`large/`). Only the web
 * build's `expoDeps.web.ts` passes a scenario on; the device's never does. The finished student (`done/`) is not
 * one of `saDemo`'s values: the web build alone imports it, so its data never reaches the device's bundle.
 */
import type { Clock } from "@studium-autopilot/core";
import type { DemoDay } from "./dates";
import type { DemoRegistration } from "./alma/pages";
import { demoRegistrations } from "./alma/registrations";
import { DEMO_EXCEPTIONS, type AlmaException, type AlmaSeries } from "./alma/timetable";
import { EDGE_EXCEPTIONS } from "./edge/alma";
import type { DemoUserData } from "./student/userData";
import { WORST_FIRST_NAMES, WORST_SERIES } from "./worst";

/** `done`: the finished student, whose data `student` makes (`done/`, the web build's import alone). */
export type DemoVariant =
  | { data: "normal" }
  | { data: "worst"; firstName: string }
  | { data: "edge" }
  | { data: "large" }
  | { data: "new" }
  | { data: "done"; student: (clock: Clock) => DemoUserData };

export const NORMAL_DEMO: DemoVariant = { data: "normal" };
export const EDGE_DEMO: DemoVariant = { data: "edge" };
export const LARGE_DEMO: DemoVariant = { data: "large" };
/** The normal student on their first day with the app: nothing of the Lernplan ticked, no plan setting made. */
export const NEW_DEMO: DemoVariant = { data: "new" };

/**
 * The demo a launch asks for (`saDemo`): "1" the normal one, "worst" the worst case with three first names, "worst-<name>" with
 * another of `WORST_FIRST_NAMES`, "edge" the edge case, "large" the real-size one, "new" the student who opens the Lernplan for the first time; null for anything else (no demo).
 */
export function demoVariantOf(value: string | null | undefined): DemoVariant | null {
  if (value === "1") return NORMAL_DEMO;
  if (value === "edge") return EDGE_DEMO;
  if (value === "large") return LARGE_DEMO;
  if (value === "new") return NEW_DEMO;
  const match = /^worst(?:-([a-z]+))?$/.exec(value ?? "");
  if (!match) return null;
  const key = (match[1] ?? "three") as keyof typeof WORST_FIRST_NAMES;
  return Object.hasOwn(WORST_FIRST_NAMES, key) ? { data: "worst", firstName: WORST_FIRST_NAMES[key] } : null;
}

/**
 * The Alma of a variant: the worst case's extra series and registration, the edge case's further changes in the shown week; the
 * finished student books no course (`empty`) and registers for no exam, so Alma has no enrollment window of theirs either.
 */
export function almaOf(variant: DemoVariant | undefined): {
  extra: readonly AlmaSeries[];
  exceptions: readonly AlmaException[];
  empty?: true;
  registrations?: (day: DemoDay) => readonly DemoRegistration[];
} {
  if (variant?.data === "done") return { extra: [], exceptions: [], empty: true };
  if (variant?.data === "worst")
    return { extra: [WORST_SERIES], exceptions: DEMO_EXCEPTIONS, registrations: demoRegistrations(true) };
  if (variant?.data === "edge")
    return { extra: [], exceptions: [...DEMO_EXCEPTIONS, ...EDGE_EXCEPTIONS], registrations: demoRegistrations() };
  return { extra: [], exceptions: DEMO_EXCEPTIONS, registrations: demoRegistrations() };
}
