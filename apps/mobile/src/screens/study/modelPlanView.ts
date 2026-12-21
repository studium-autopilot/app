/**
 * What the Musterstudienplan shows: the Varianten that have a plan, the student's first, or, when none of the programme's
 * Varianten has one, the sentence that says so in the plan's place.
 */
import type { StudyData, StudyTimeline, TrackId } from "@studium-autopilot/core";
import { modelPlanGrid, type PlanColumn } from "./semesterPlan";

type Track = StudyData["catalog"]["tracks"][number];
export type PlannedTrack = Track & { columns: PlanColumn[] };

export type ModelPlanView =
  /** The Varianten with a plan, the student's (`chosen`) first: never empty. */
  { kind: "plan"; tracks: readonly [PlannedTrack, ...PlannedTrack[]] } | { kind: "none"; text: string };

/** Each Variante with its plan's columns, the chosen one first; a Variante without a plan is left out. */
export function modelPlanView(study: StudyData, chosen: TrackId | null, timeline: StudyTimeline): ModelPlanView {
  const [first, ...rest] = [...study.catalog.tracks]
    .sort((a, b) => Number(b.id === chosen) - Number(a.id === chosen))
    .map((track) => ({ ...track, columns: modelPlanGrid(study, track.id, timeline) }))
    .filter((track) => track.columns.length);
  return first
    ? { kind: "plan", tracks: [first, ...rest] }
    : { kind: "none", text: "Für diesen Studiengang gibt es keinen Musterstudienplan." };
}
