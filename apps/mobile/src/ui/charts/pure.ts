/**
 * Pure TypeScript geometry, layout, and data models for charts, calendars, timelines, and week grids.
 * Safe to import from Node unit tests, widgets, and pure screen models (zero React Native runtime imports).
 */
import { SPACE } from "../tokens/theme";

/** Every space inside `SemesterColumns` (between columns, cells, and a cell's parts). */
export const COLUMN_GAP = SPACE.xs;

export { boxContent } from "./boxContent";
export { MIN_PIECE, boxLines, linesFit, nameForms, nameHead, roomForm, roomForms } from "./boxLines";
export type { CellLook } from "./CellLegend";
export { chipText, linesHold } from "./chipText";
export type { PinText } from "./ExamDayStrip";
export { dayStrip, examSeason, periodStrip, type ExamSeason, type PeriodStrip, type StripPin } from "./examSeason";
export { linesHold } from "./chipText";
export { elasticAxis, type ElasticAxis } from "./elasticAxis";
export { monthWeeks, type MonthEntry } from "./monthLanes";
export type { DayPhase } from "./monthPhases";
export { moreLine, parallelSet } from "./parallelLines";
export { TAP_SLOP } from "./scrub";
export { openRegistrationAction, seasonAction } from "./seasonAction";
export type { ColumnCell, ColumnMarker, MarkerState, SemesterColumn } from "./SemesterColumns";
export { parallelEntries, roomStyleFor } from "./weekBoxes";
export type { WeekLook } from "./WeekBox";
export { sessionStyle, styleLegend } from "./weekLegend";
export { hourAtSize } from "./weekPlacement";
