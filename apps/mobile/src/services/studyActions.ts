/**
 * The student's own study rows: profile (`profileActions.ts`), module states, own courses, event states, own events, hidden series,
 * followed groups and hidden topics and to-dos (`todoActions.ts`; the study plan's rows: `planActions.ts`). Each write is one
 * transaction stamped inside it (`writeRows`), a value that builds on the stored one read there, and then replaces the in-memory copy.
 */
import {
  catalogOf,
  correctedKey,
  isGradeCompatible,
  moduleScale,
  type EventState,
  type EventTopic,
  type ModuleCode,
  type ModuleState,
  type OwnCourse,
  type StudyEvent,
} from "@studium-autopilot/core";
import * as userRepo from "../data/userRepo";
import type { Stamp } from "../data/stamp";
import type { SyncedTx } from "../data/syncedTx";
import type { OwnEventInput } from "../state/store";
import { randomId } from "./randomId";
import { writeRows } from "./rowWrite";
import type { Runtime } from "./runtime";
export {
  chooseFamily,
  choosePartPo,
  chooseParts,
  choosePo,
  completeFirstStart,
  followFirstStart,
  writeProfile,
  type ProfileSource,
} from "./profileActions";
export { addTodo, deleteTodo, keepTodo, setTodoDone, writeTodoDone } from "./todoActions";

export async function setModuleState(
  rt: Runtime,
  code: ModuleCode,
  patch: Partial<Omit<ModuleState, "code">>,
): Promise<void> {
  const next = await writeRows(rt, async (tx, at) => {
    const stored = await userRepo.loadUserState(tx);
    const current = stored.modules.find((m) => m.code === code) ?? {
      code,
      status: "open" as const,
    };
    const state: ModuleState = { ...current, ...patch, code };
    // On a status-only change, decide from the live stored record whether its grade still fits the new status.
    if (patch.status !== undefined && !("grade" in patch) && state.grade !== undefined) {
      const scale = moduleScale(catalogOf(stored.profile), code);
      if (!isGradeCompatible(state.grade, patch.status, scale)) delete state.grade;
    }
    // `undefined` in a patch clears the field (a grade removed): drop it so the stored JSON has no such key.
    for (const key of Object.keys(state) as (keyof ModuleState)[]) if (state[key] === undefined) delete state[key];
    await userRepo.putModuleState(tx, state, at);
    return state;
  });
  rt.user = {
    ...rt.user,
    modules: [...rt.user.modules.filter((m) => m.code !== code), next].sort((a, b) => (a.code < b.code ? -1 : 1)),
  };
}

/** Adds an own course (id null) or replaces one; returns its id. */
export async function saveOwnCourse(rt: Runtime, id: string | null, input: Omit<OwnCourse, "id">): Promise<string> {
  const course: OwnCourse = {
    id: id ?? `course-${randomId(rt.deps.random)}`,
    title: input.title.trim(),
    ects: input.ects,
    passed: input.passed,
    ...(input.grade !== undefined ? { grade: input.grade } : {}),
    ...(input.block !== undefined ? { block: input.block } : {}),
  };
  await writeRows(rt, (tx, at) => userRepo.putOwnCourse(tx, course, at));
  rt.user = { ...rt.user, courses: [...rt.user.courses.filter((c) => c.id !== course.id), course] };
  return course.id;
}

export async function deleteOwnCourse(rt: Runtime, id: string): Promise<void> {
  await writeRows(rt, (tx, at) => userRepo.deleteOwnCourse(tx, id, at));
  rt.user = { ...rt.user, courses: rt.user.courses.filter((c) => c.id !== id) };
}

type EventStatePatch = { done?: boolean; hidden?: boolean; note?: string | null };

/** An event's state as stored, changed by `patch`, inside the caller's transaction. */
async function writeEventState(tx: SyncedTx, at: Stamp, eventId: string, patch: EventStatePatch): Promise<EventState> {
  const stored = (await userRepo.loadUserState(tx)).eventStates.find((s) => s.eventId === eventId);
  const state: EventState = { ...(stored ?? { eventId, done: false, hidden: false }), updatedAt: at.at };
  if (patch.done !== undefined) state.done = patch.done;
  if (patch.hidden !== undefined) state.hidden = patch.hidden;
  if (patch.note === null || patch.note?.trim() === "") delete state.note;
  else if (patch.note !== undefined) state.note = patch.note;
  await userRepo.putEventState(tx, state, at);
  return state;
}

const keepEventState = (rt: Runtime, state: EventState) => {
  rt.user = { ...rt.user, eventStates: [...rt.user.eventStates.filter((s) => s.eventId !== state.eventId), state] };
};

export async function setEventState(rt: Runtime, eventId: string, patch: EventStatePatch): Promise<void> {
  keepEventState(rt, await writeRows(rt, (tx, at) => writeEventState(tx, at, eventId, patch)));
}

function ownEvent(id: string, input: OwnEventInput): StudyEvent {
  return {
    id,
    source: "own",
    title: input.title.trim(),
    category: input.category,
    start: input.start,
    ...(input.startMinute !== undefined ? { startMinute: input.startMinute } : {}),
    ...(input.endMinute !== undefined ? { endMinute: input.endMinute } : {}),
    ...(input.moduleCode ? { moduleCode: input.moduleCode } : {}),
    ...(input.place?.trim() ? { place: input.place.trim() } : {}),
    optional: false,
    estimated: false,
    resit: false,
    interimTest: false,
    cancelled: false,
  };
}

export async function saveOwnEvent(rt: Runtime, id: string | null, input: OwnEventInput): Promise<string> {
  const eventId = id ?? `own:${randomId(rt.deps.random, 16)}`;
  const event = ownEvent(eventId, input);
  // The note is event state, like the note on any other event; one transaction with the event, so a kill keeps both or neither.
  const withNote = input.note !== undefined || id !== null;
  const state = await writeRows(rt, async (tx, at) => {
    await userRepo.putOwnEvent(tx, event, at);
    return withNote ? writeEventState(tx, at, eventId, { note: input.note ?? null }) : null;
  });
  rt.user = { ...rt.user, ownEvents: [...rt.user.ownEvents.filter((e) => e.id !== eventId), event] };
  if (state) keepEventState(rt, state);
  return eventId;
}

export async function deleteOwnEvent(rt: Runtime, id: string): Promise<void> {
  await writeRows(rt, (tx, at) => userRepo.deleteOwnEvent(tx, id, at));
  rt.user = { ...rt.user, ownEvents: rt.user.ownEvents.filter((e) => e.id !== id) };
}

export async function setSeriesHidden(rt: Runtime, seriesId: string, hidden: boolean): Promise<void> {
  await writeRows(rt, (tx, at) => userRepo.putHiddenSeries(tx, seriesId, hidden, at));
  const next = new Set(rt.user.hiddenSeries);
  if (hidden) next.add(seriesId);
  else next.delete(seriesId);
  rt.user = { ...rt.user, hiddenSeries: next };
}

export async function setGroupFollowed(rt: Runtime, groupId: string, follows: boolean): Promise<void> {
  await writeRows(rt, (tx, at) => userRepo.putFollowedGroup(tx, groupId, follows, at));
  rt.user = { ...rt.user, follows: new Map([...rt.user.follows, [groupId, follows]]) };
}

export async function setTopicHidden(rt: Runtime, topic: EventTopic, hidden: boolean): Promise<void> {
  await writeRows(rt, (tx, at) => userRepo.putHiddenTopic(tx, topic, hidden, at));
  const next = new Set(rt.user.hiddenTopics);
  if (hidden) next.add(topic);
  else next.delete(topic);
  rt.user = { ...rt.user, hiddenTopics: next };
}

/**
 * The student's group of a course (`CourseGroups.key`); null forgets the choice. `ilias`: the group ILIAS names, which the choice
 * corrects (`correctedKey`); null where this device knows of none, which leaves a correction made on another device.
 */
export async function chooseGroup(
  rt: Runtime,
  courseKey: string,
  seriesId: string | null,
  ilias: string | null,
): Promise<void> {
  const corrected = correctedKey(courseKey);
  await writeRows(rt, async (tx, at) => {
    if (seriesId === null) {
      const stored = (await userRepo.loadUserState(tx)).groupChoices;
      for (const key of [courseKey, corrected]) if (stored.has(key)) await userRepo.deleteGroupChoice(tx, key, at);
      return;
    }
    await userRepo.putGroupChoice(tx, courseKey, seriesId, at);
    if (ilias !== null) await userRepo.putGroupChoice(tx, corrected, ilias, at);
  });
  const next = new Map(rt.user.groupChoices);
  if (seriesId === null) {
    next.delete(courseKey);
    next.delete(corrected);
  } else {
    next.set(courseKey, seriesId);
    if (ilias !== null) next.set(corrected, ilias);
  }
  rt.user = { ...rt.user, groupChoices: next };
}
