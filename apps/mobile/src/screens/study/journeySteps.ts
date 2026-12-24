/** The Studienreise as one column (`JourneyList`): its stations, milestones, today and the goal in the order of time. Pure. */
import type { IsoDate } from "@studium-autopilot/core";
import type { JourneyView, MilestoneView, StationView } from "./journeyModel";

export type JourneyStep = (
  | { kind: "station"; station: StationView }
  | { kind: "milestone"; milestone: MilestoneView }
  | { kind: "here" }
  | { kind: "goal" }
) & {
  key: string;
  /** The line up to the step, and on from it, lies behind today. */
  walkedTo: boolean;
  walkedFrom: boolean;
};

type Placed = { at: IsoDate; order: number; step: Omit<JourneyStep, "walkedTo" | "walkedFrom"> };

/**
 * A milestone done or over stands before "Du bist hier", every other one after it, as on the winding path; on one day a semester
 * begins first. With the degree reached, or a day before the first semester or after the last, the marks keep their order.
 */
export function journeySteps(view: JourneyView, today: IsoDate): JourneyStep[] {
  const placed: Placed[] = [
    ...view.stations.map((station) => ({
      at: station.start,
      order: 0,
      step: { kind: "station" as const, key: station.key, station },
    })),
    ...view.milestones.map((milestone) => ({
      at: milestone.behind ? min(milestone.at, today) : max(milestone.at, today),
      order: milestone.behind ? 1 : 3,
      step: { kind: "milestone" as const, key: milestone.kind, milestone },
    })),
    ...(view.goal.reached ? [] : [{ at: today, order: 2, step: { kind: "here" as const, key: "here" } }]),
  ].sort((a, b) => (a.at === b.at ? a.order - b.order : a.at < b.at ? -1 : 1));
  const steps = [...placed.map(({ step }) => step), { kind: "goal" as const, key: "goal" }];
  // Everything up to today is walked; with the degree reached, all of it.
  const here = view.goal.reached ? steps.length : steps.findIndex((step) => step.kind === "here");
  return steps.map((step, index) => ({ ...step, walkedTo: index <= here, walkedFrom: index < here }) as JourneyStep);
}

const min = (a: IsoDate, b: IsoDate) => (a < b ? a : b);
const max = (a: IsoDate, b: IsoDate) => (a > b ? a : b);
