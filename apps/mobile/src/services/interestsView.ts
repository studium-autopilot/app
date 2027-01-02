/** Which events the student follows, for the snapshot: the groups, their choice and what their department adds, each memoised. */
import {
  departmentsOf,
  followedGroups,
  groupDepartmentsOf,
  hasDepartmentGroups,
  inCentralDepartment,
  type EventTopic,
  type SourceGroup,
} from "@studium-autopilot/core";
import type { InterestsSnapshot } from "../state/store";
import { memo } from "./memo";
import type { Runtime } from "./runtime";

export function createInterestsView() {
  const departments = memo(departmentsOf);
  const groupDepartments = memo(groupDepartmentsOf);
  const followed = memo(
    (follows: ReadonlyMap<string, boolean>, depts: ReadonlySet<string>, groups: readonly SourceGroup[]) =>
      followedGroups(follows, depts, groups),
  );
  const interests = memo(
    (
      groups: readonly SourceGroup[],
      following: ReadonlySet<string>,
      hiddenTopics: ReadonlySet<EventTopic>,
      inDepartment: boolean,
      depts: ReadonlySet<string>,
      groupDepts: ReadonlyMap<string, string | null>,
      hasOwnGroups: boolean,
    ): InterestsSnapshot => ({
      groups,
      followedGroups: following,
      hiddenTopics,
      inDepartment,
      departments: depts,
      groupDepartments: groupDepts,
      hasDepartmentGroups: hasOwnGroups,
    }),
  );
  return {
    departments,
    interests(rt: Runtime): InterestsSnapshot {
      const depts = departments(rt.catalog);
      const groups = rt.reference.sourceGroups;
      return interests(
        groups,
        followed(rt.user.follows, depts, groups),
        rt.user.hiddenTopics,
        inCentralDepartment(rt.catalog),
        depts,
        groupDepartments(groups),
        hasDepartmentGroups(groups, depts),
      );
    },
  };
}
