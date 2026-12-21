/**
 * Test support, imported only by tests: invented study events and the data a notification plan is made from (the bundled
 * catalog and calendar, one registered module S100), planned on 09.11.2026 at 10:00.
 */
import {
  berlinToUtc,
  bundledCatalog,
  publishedCalendar,
  type StudyData,
  type StudyEvent,
} from "@studium-autopilot/core";

export const NOW = berlinToUtc("2026-11-09", 600);

/** A central date is Pflicht unless a test says otherwise: only mandatory dates ring (`isMandatory`). */
export function event(
  fields: Partial<StudyEvent> & Pick<StudyEvent, "id" | "source" | "title" | "category" | "start">,
): StudyEvent {
  return {
    optional: false,
    estimated: false,
    resit: false,
    interimTest: false,
    cancelled: false,
    ...(fields.source === "central" ? { topic: "required" as const } : {}),
    ...fields,
  };
}

export function planData(events: StudyEvent[]): StudyData {
  return {
    catalog: bundledCatalog(),
    calendar: publishedCalendar(),
    profile: { studyStart: "WS 2025/26", track: "economics", leaveSemesters: [] },
    modules: [{ code: "S100", status: "registered" }],
    events,
    eventStates: [],
    courses: [],
  };
}
