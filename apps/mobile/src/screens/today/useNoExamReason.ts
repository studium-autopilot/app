import type { IsoDate } from "@studium-autopilot/core";
import { useMemo } from "react";
import { useSnapshotSelector } from "../../state/store";
import { examsModel, noExamReason, type NoExamReason } from "../dates/datesModel";

/** What Heute's tile says while no exam has a date (`noExam`), from the data Prüfungen reads. */
export function useNoExamReason(today: IsoDate): NoExamReason {
  const study = useSnapshotSelector((s) => s.study);
  return useMemo(() => noExamReason(examsModel(study, today), study), [study, today]);
}
