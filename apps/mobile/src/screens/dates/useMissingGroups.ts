import { semesterOfDate, type CourseGroups, type IsoDate } from "@studium-autopilot/core";
import { useMemo } from "react";
import type { ConnectionsSnapshot } from "../../state/connections";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { missingGroups } from "./groups";

/**
 * ILIAS may still name the student's groups: they signed in, and no refresh has read their courses to the end yet. What is known
 * by then says nothing: the courses come first, the sessions that tell a group's time last. Asking for a group is the last
 * resort, never the start, but a first refresh that failed doesn't hold it back.
 */
export function groupsPending({
  uniLogin,
  refresh,
}: Pick<ConnectionsSnapshot, "uniLogin"> & {
  refresh: Pick<ConnectionsSnapshot["refresh"], "running" | "runs" | "documentsReadAt">;
}): boolean {
  return uniLogin.stored && refresh.documentsReadAt === null && (refresh.running || refresh.runs === 0);
}

const NONE: readonly CourseGroups[] = [];

/** This semester's courses whose group the student has to name themselves (`missingGroups`), once Alma and ILIAS were asked. */
export function useMissingGroups(today: IsoDate): readonly CourseGroups[] {
  const { courses, pending } = useSnapshotSelector(
    (s) => ({ courses: s.courseGroups, pending: groupsPending(s.connections) }),
    shallowEqual,
  );
  return useMemo(() => (pending ? NONE : missingGroups(courses, semesterOfDate(today))), [courses, pending, today]);
}
