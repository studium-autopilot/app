/** The two calendar feeds: everything in the ILIAS calendar, the student's Alma timetable. Spec: docs/calendars.md. */
export { iliasCalendar, type IliasCalendarCounts, type IliasCalendarOptions, type IliasCalendarResult } from "./iliasCalendar";
export { ALMA_TIMETABLE_READER, almaTimetable, type AlmaTimetableOptions, type AlmaTimetableResult } from "./almaTimetable";
export type { IcsWarning, IcsWarningCode } from "./parse";
