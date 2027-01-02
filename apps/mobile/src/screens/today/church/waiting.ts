import { isDone, studyProgress, type IsoDate, type StudyData } from "@studium-autopilot/core";

/** The modules of the running semester that are still to pass: the hewn blocks beside the church. */
export function waitingModules(study: StudyData, today: IsoDate): number {
  const current = studyProgress(study, today).semesters.find(({ when }) => when === "current");
  return current?.modules.filter((module) => module.inPlan && !isDone(module.status)).length ?? 0;
}
