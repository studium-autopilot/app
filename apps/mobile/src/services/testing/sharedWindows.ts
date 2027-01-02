/** A student's exam registrations as the central data has them, one entry per department, through the app's own study view. */
import {
  followedGroups,
  groupDepartmentsOf,
  type EventState,
  type IsoDate,
  type StudyData,
  type StudyEvent,
} from "@studium-autopilot/core";
import type { EnrollmentCheck } from "../../state/connections";
import { createStudyView } from "../studyView";
import { event, planData } from "./planData";

export const TODAY = "2026-11-09";
export const GROUPS = [
  { id: "pruefungsamt", kind: "university" as const, department: "wiwi" },
  ...["geschichte", "politik", "sport", "anglistik"].map((department) => ({
    id: `pruefungsamt-${department}`,
    kind: "university" as const,
    department,
  })),
];

export const window = (
  group: string,
  name: string,
  fields: Partial<StudyEvent> & { until?: IsoDate } = {},
): StudyEvent => {
  const { until = "2027-01-18", ...rest } = fields;
  return event({
    id: `central:${name}`,
    source: "central",
    title: `Prüfungsanmeldung ${name} WS 2026/27`,
    category: "deadline",
    start: "2026-12-07",
    end: until,
    place: "Alma",
    groupId: group,
    info: `Text für ${name}.`,
    sourceUrl: `https://uni-tuebingen.de/${encodeURIComponent(name)}/`,
    registration: { kind: "exam", from: "2026-12-07", until },
    ...rest,
  });
};
/** The student's word on `one`; ticked off unless `state` says otherwise. */
export const ticked = (one: StudyEvent, state: Partial<EventState> = { done: true }): EventState => ({
  eventId: one.id,
  done: false,
  hidden: false,
  updatedAt: 0,
  ...state,
});

/** What the app hands its screens for a student of `departments`, with Alma's page "Belegungen" once it is read. */
export function study(
  central: StudyEvent[],
  departments: string[],
  eventStates: EventState[] = [],
  enrollments: EnrollmentCheck | null = null,
): StudyData {
  const { catalog, calendar, profile } = planData([]);
  const empty = { series: [], sessions: [] };
  const mine = new Set(departments);
  return createStudyView().study({
    ...{ catalog, calendar, profile, modules: [], central, offers: [], ilias: [], own: [], eventStates, courses: [] },
    enrollments,
    interests: {
      followedGroups: followedGroups(new Map(), mine, GROUPS),
      hiddenTopics: new Set(),
      inDepartment: mine.has("wiwi"),
      departments: mine,
      groupDepartments: groupDepartmentsOf(GROUPS),
    },
    ...{ memberships: [], timetables: { central: empty, alma: empty }, hiddenSeries: new Set<string>() },
    ...{ iliasGroups: [], groupChoices: new Map<string, string>(), today: TODAY },
  });
}
