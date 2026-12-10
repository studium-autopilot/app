/**
 * What a student follows and hides among the central dates: the groups of `quellen.json` they follow, and the topics they hide.
 * A date of a group reaches the student only while they follow that group, a date of a hidden topic never does, and a `required`
 * date (Pflicht) always does. Dates without a group reach everyone, subject to their topic.
 */
import type { EventTopic, StudyEvent } from "./types";

export interface Interests {
  followedGroups: ReadonlySet<string>;
  hiddenTopics: ReadonlySet<EventTopic>;
}

/** Followed until the student decides otherwise: the department, the university, the examinations office, the student council. */
export const DEFAULT_FOLLOWED_GROUPS: readonly string[] = ["fachbereich", "universitaet", "pruefungsamt", "fachschaft"];

/** The followed groups from the student's choices (group id → follows); a group without a choice follows the default. */
export function followedGroups(choices: ReadonlyMap<string, boolean>): ReadonlySet<string> {
  const followed = new Set(DEFAULT_FOLLOWED_GROUPS);
  for (const [groupId, follows] of choices) {
    if (follows) followed.add(groupId);
    else followed.delete(groupId);
  }
  return followed;
}

export function isFollowed(event: StudyEvent, interests: Interests): boolean {
  if (event.topic === "required") return true;
  if (event.topic !== undefined && interests.hiddenTopics.has(event.topic)) return false;
  return event.groupId === undefined || interests.followedGroups.has(event.groupId);
}
