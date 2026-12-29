import type { IsoDate } from "@studium-autopilot/core";
import { useMemo } from "react";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { undatedModules } from "../dates/almaEnrollments";
import { examsModel, noExamReason, type NoExamReason } from "../dates/datesModel";

/** What Heute's tile says while no exam has a date (`noExam`), from the data Prüfungen reads. */
export function useNoExamReason(today: IsoDate): NoExamReason {
  const { study, enrollments } = useSnapshotSelector(
    (s) => ({ study: s.study, enrollments: s.enrollments }),
    shallowEqual,
  );
  return useMemo(() => {
    const model = examsModel(study, today);
    return noExamReason(model, undatedModules(model.overview, enrollments, study.catalog, today), study);
  }, [study, enrollments, today]);
}
