import { semesterOfDate, type CourseGroups, type IsoDate } from "@studium-autopilot/core";
import { useMemo } from "react";
import type { ConnectionsSnapshot } from "../../state/connections";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { missingGroups } from "./groups";

/**
 * ILIAS may still name the student's groups: they signed in, no course of theirs is known yet, and the first refresh hasn't
 * ended. Asking for a group is the last resort, never the start.
 */
export function groupsPending(
  {
    uniLogin,
    refresh,
  }: Pick<ConnectionsSnapshot, "uniLogin"> & {
    refresh: Pick<ConnectionsSnapshot["refresh"], "running" | "runs">;
  },
  courses: number,
): boolean {
  return uniLogin.stored && courses === 0 && (refresh.running || refresh.runs === 0);
}

const NONE: readonly CourseGroups[] = [];

/** This semester's courses whose group the student has to name themselves (`missingGroups`), once Alma and ILIAS were asked. */
export function useMissingGroups(today: IsoDate): readonly CourseGroups[] {
  const { courses, pending } = useSnapshotSelector(
    (s) => ({ courses: s.courseGroups, pending: groupsPending(s.connections, s.documents.modules.length) }),
    shallowEqual,
  );
  return useMemo(() => (pending ? NONE : missingGroups(courses, semesterOfDate(today))), [courses, pending, today]);
}
