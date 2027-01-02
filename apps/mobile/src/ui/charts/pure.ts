/**
 * Pure TypeScript geometry, layout, and data models for charts, calendars, timelines, and week grids.
 * Safe to import from Node unit tests, widgets, and pure screen models (zero React Native runtime imports).
 */
import { SPACE } from "../tokens/theme";

/** Every space inside `SemesterColumns` (between columns, cells, and a cell's parts). */
export const COLUMN_GAP = SPACE.xs;

export { type BoxContent, boxContent } from "./boxContent";
export { MIN_PIECE, boxLines, linesFit, nameForms, nameHead, roomForm, roomForms, type RoomStyle } from "./boxLines";
export type { CellLook } from "./CellLegend";
export { chipText, linesHold } from "./chipText";
export type { PinText } from "./ExamDayStrip";
export { dayStrip, examSeason, periodStrip, type ExamSeason, type PeriodStrip, type StripPin } from "./examSeason";
export { struckRuns } from "./exceptionLines";
export { kindsBetween, monthWeeks, type MonthEntry } from "./monthLanes";
export { phaseLegend, phasesBetween, type DayPhase } from "./monthPhases";
export { PARALLEL_LINE, moreLine, parallelFrame, parallelLayout, parallelSet } from "./parallelLines";
export { TAP_SLOP } from "./scrub";
export { openRegistrationAction, seasonAction } from "./seasonAction";
export type { ColumnCell, ColumnMarker, MarkerState, SemesterColumn } from "./SemesterColumns";
export { boxFrame, boxNeed, frameText, gridBoxContent, parallelEntries, roomStyleFor, twinsOf } from "./weekBoxes";
export type { WeekLook } from "./WeekBox";
export { sessionStyle, styleLegend } from "./weekLegend";
export { crowdedScale, drawnBox, hourAtSize, hourAxis, place, scaleHeight, type Drawn } from "./weekPlacement";
