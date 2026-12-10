/**
 * Which central timetable series a student sees, decided when reading: the courses of this semester's modules in their plan
 * (where the study rules place the module, or registered or running now), never of passed ones. The rules are the study
 * model's (`inPlan`, `placement`); events go through its `isRelevantEvent`. Alma, group and own series are the student's own.
 */
import type { CourseSeries } from "../events/types";
import type { IsoDate } from "../time/isoDate";
import { catalogModule } from "../study/catalog/lookup";
import type { StudyData } from "../study/data";
import { isDone, stateOf } from "../study/plan/status";
import { inPlan, placement } from "../study/rules/track";
import { semesterOfDate, type SemesterName } from "../study/semester/semesterName";
import type { StudyTimeline } from "../study/semester/studySemesters";

export type SeriesRelevanceData = Pick<StudyData, "catalog" | "profile" | "modules"> & { timeline: StudyTimeline };

export function isRelevantSeries(series: CourseSeries, data: SeriesRelevanceData, today: IsoDate): boolean {
  if (series.source !== "central") return true;
  const semester = semesterOfDate(today);
  return series.semester === semester && takesCourse(series, data, semester);
}

/**
 * A central course of a module the student takes in the course's own semester (`current` or a later one): not passed, running or
 * registered this semester, or placed in the course's semester by the study rules. Its enrollment window concerns them before
 * that semester begins; a module running now says nothing about its course next semester.
 */
export function takesCourse(series: CourseSeries, data: SeriesRelevanceData, current: SemesterName): boolean {
  if (series.moduleCode === undefined) return false;
  const module = catalogModule(data.catalog, series.moduleCode);
  if (!module) return false;
  const state = stateOf(data.modules, module.code);
  if (state && isDone(state.status)) return false;
  if ((state?.status === "running" || state?.status === "registered") && series.semester === current) return true;
  if (!inPlan(data.catalog, module, state, data.profile.track)) return false;
  return placement(data.catalog, data.timeline, module, state, data.profile.track)?.semester === series.semester;
}
