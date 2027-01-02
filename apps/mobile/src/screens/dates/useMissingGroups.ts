import { semesterOfDate, type CourseGroups, type IsoDate } from "@studium-autopilot/core";
import { useMemo } from "react";
import type { ConnectionsSnapshot, RefreshRun } from "../../state/connections";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { missingGroups } from "./groups";

type Connections = Pick<ConnectionsSnapshot, "uniLogin"> & {
  refresh: Pick<ConnectionsSnapshot["refresh"], "running" | "runs" | "lastSuccessAt" | "feedsReadAt">;
  refreshRuns: readonly Pick<RefreshRun, "startedAt" | "unreached">[];
};

/**
 * A refresh of the student's ILIAS and Alma has succeeded, in this launch or an earlier one. The last success alone doesn't say
 * so: the first start's central fetch is one too, and the log drops its oldest runs (a week at home without eduVPN).
 */
function readOnce({ refresh: { lastSuccessAt, feedsReadAt }, refreshRuns }: Connections): boolean {
  if (lastSuccessAt === null) return false;
  if (feedsReadAt.ilias !== null && feedsReadAt.ilias <= lastSuccessAt) return true;
  return refreshRuns.some((run) => !run.unreached && run.startedAt <= lastSuccessAt);
}

/**
 * ILIAS may still name the student's groups: they signed in, and the first refresh hasn't ended. The courses known by then say
 * nothing: they come first, the sessions that tell a group's time last. Asking for a group is the last resort, never the start,
 * but a first refresh that failed doesn't hold it back.
 */
export function groupsPending(connections: Connections): boolean {
  const { uniLogin, refresh } = connections;
  return uniLogin.stored && (refresh.running || refresh.runs === 0) && !readOnce(connections);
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
