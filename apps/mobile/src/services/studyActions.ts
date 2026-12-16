/**
 * The student's own study rows: profile, module states, own courses, event states, own events, hidden series, followed groups and hidden
 * topics and to-dos (the study plan's rows: `planActions.ts`). Each write is one transaction stamped inside it (`writeRows`), a value
 * that builds on the stored one read there, and then replaces the in-memory copy.
 */
import {
  berlinToday,
  catalogOf,
  degreeOf,
  familyOf,
  partsForStart,
  partsOfPick,
  partsWith,
  poChoices,
  poForStart,
  poOfFamily,
  programmeOf,
  type EventState,
  type EventTopic,
  type IsoDate,
  type ModuleCode,
  type ModuleState,
  type OwnCourse,
  type ProgrammeFamily,
  type ProgrammeId,
  type SemesterName,
  type StudyEvent,
  type StudyProfile,
  type Todo,
} from "@studium-autopilot/core";
import {
  deleteGroupChoice,
  deleteOwnCourse as deleteOwnCourseRow,
  deleteOwnEvent as deleteOwnEventRow,
  deleteTodo as deleteTodoRow,
  putEventState,
  putFollowedGroup,
  putGroupChoice,
  putHiddenSeries,
  putHiddenTopic,
  putModuleState,
  putOwnCourse,
  putOwnEvent,
  putTodo,
  loadUserState,
} from "../data/userRepo";
import { profileOf, profileRow, provisionalHeld, writeProfileFields, type ProfilePatch } from "../data/profileRow";
import { followProgramme } from "./documents";
import type { Stamp } from "../data/stamp";
import type { SyncedTx } from "../data/syncedTx";
import type { AnsweredTrack, OwnEventInput } from "../state/store";
import { randomId } from "./randomId";
import { syncedWrite, writeRows } from "./rowWrite";
import type { Runtime } from "./runtime";

/**
 * Who writes the profile. An answer of the first start is provisional (docs/sync.md › First start): the student may have set up
 * another device whose profile hasn't come down yet, and that profile wins over it field by field on every device. An edit stands.
 */
export type ProfileSource = "firstStart" | "edit";

/**
 * Writes the fields `patch` names into the stored profile, read and written in one transaction, field by field: a field a merge
 * brought meanwhile stays unless the patch names it, and a first start's answer gives way to a field another device wrote for
 * real (`data/profileRow.ts`). Track ids belong to a programme: a track the programme doesn't have goes back to open, so a change
 * of programme asks for the choice again; the two are written together, so a merge never pairs one device's programme with
 * another's track. Module states and courses stay; codes the new catalog doesn't know simply don't count there.
 *
 * A study start written without a programme takes the PO along from the PO stored here, in this same transaction (`poForStart`),
 * so a programme that sync, Obsidian or a pending sign-in brought meanwhile is the one that moves, never one a screen still showed:
 * an edit moves it from the stored start to the new one (from none where no start was stored, so the newest PO, the default
 * without a start, follows the start the student sets later), and so does each start tap of the first start (`followFirstStart`);
 * its completion checks it against its final start alone (`completeFirstStart`). A first start's answer, its completion included,
 * that reaches the write once the
 * stored profile is onboarded is dropped: that first start is over (its completion ran, or another device's finished profile
 * synced in), and its answer would undo the completion's check. The store drops a completion once it shows the profile
 * onboarded; this check covers the merge that commits between that look and the write. `onlyIf` drops the write unless the
 * stored profile still is what the caller's choice was made for.
 */
export async function writeProfile(rt: Runtime, patch: ProfilePatch, source: ProfileSource, onlyIf?: (stored: StudyProfile) => boolean): Promise<void> {
  await profileWrite(rt, patch, source, onlyIf);
}

/** A study start moving `from` one semester `to` another, for `poForStart`. */
interface StartMove {
  from: SemesterName | null;
  to: SemesterName;
}

/**
 * The first start's study start moved on the screen, which holds the start until the completion: the stored PO follows it inside
 * the write (`poForStart`), so each tap moves the PO the tap before left, however fast they come, never one the screen still
 * showed. The screen's Variante belongs to the PO it was answered for, so the screen needs no word of the move. Dropped once the
 * profile is onboarded.
 */
export async function followFirstStart(rt: Runtime, from: SemesterName, to: SemesterName): Promise<void> {
  await profileWrite(rt, {}, "firstStart", undefined, { from, to });
}

/**
 * The first start completes with the study start the screen held: the stored PO is checked against that start alone, and the
 * Variante is kept only under the PO it was answered for. A PO that moved since (a start tap's write still on its way when the
 * student finished, sync, Obsidian, or this check) asks for its own, also where the two POs share track ids (B.A.
 * Erziehungswissenschaft PO 2018 and Soziale Arbeit und Weiterbildung PO 2026): the same id needn't be the same answer.
 */
export async function completeFirstStart(rt: Runtime, studyStart: SemesterName, track: "open" | AnsweredTrack): Promise<void> {
  await profileWrite(
    rt,
    (stored) => {
      const today = berlinToday(rt.deps.clock);
      const programme = stored.programme === undefined ? undefined : poForStart(stored.programme, studyStart, studyStart, today);
      const parts = movedParts(stored, studyStart, studyStart, today);
      const kept = track !== "open" && track.of === programmeOf({ programme }) ? track.id : "open";
      return { studyStart, onboarded: true, ...(programme !== stored.programme ? { programme } : {}), ...(parts ? { parts } : {}), track: kept };
    },
    "firstStart",
  );
}

/**
 * Einstellungen › Studiengang: a programme family picked. The family the student is in keeps its PO; another one takes the PO
 * the stored study start puts the student under, read in this write, so a start that sync brought since the sheet showed it
 * picks the PO, as it would for a start edit. The programme and parts the student already has write nothing (a sheet dismissed
 * before its part step): a fresh stamp of the same choice would win over a degree another device composed meanwhile.
 */
export async function chooseFamily(rt: Runtime, family: ProgrammeFamily): Promise<void> {
  const pick = (stored: StudyProfile) => {
    const programme = poOfFamily(family, programmeOf(stored), stored.studyStart, berlinToday(rt.deps.clock));
    // A part heads its degree with the stored degree's other parts that still fit it (`partsOfPick`).
    return { programme, parts: partsOfPick(stored, programme) };
  };
  await profileWrite(
    rt,
    (stored) => {
      const { programme, parts } = pick(stored);
      return { programme, ...(parts ? { parts } : {}) };
    },
    "edit",
    (stored) => {
      const { programme, parts } = pick(stored);
      return programme !== stored.programme || JSON.stringify(parts ?? null) !== JSON.stringify(stored.parts ?? null);
    },
  );
}

/**
 * A degree's parts with each part's PO moved with the study start as a single programme's moves (`partsForStart`); null for a
 * single programme or where no part's PO moves.
 */
function movedParts(profile: StudyProfile, from: SemesterName | null, to: SemesterName, today: IsoDate): ProgrammeId[] | null {
  if (!degreeOf(profile) || !profile.parts) return null;
  const parts = partsForStart(profile.parts, from, to, today);
  return parts.some((id, i) => id !== profile.parts?.[i]) ? parts : null;
}

/**
 * `writeProfile`, also for a patch worked out from the stored profile inside the write and for a start that moves without being
 * written (`move`).
 */
async function profileWrite(
  rt: Runtime,
  patch: ProfilePatch | ((stored: StudyProfile) => ProfilePatch),
  source: ProfileSource,
  onlyIf?: (stored: StudyProfile) => boolean,
  move?: StartMove,
): Promise<void> {
  const { stamper } = rt;
  const device = rt.device.deviceId;
  const stored = await syncedWrite(rt, async (tx) => {
    const held = await profileRow(tx);
    const { profile, onboarded } = profileOf(held);
    if (source === "firstStart" && onboarded) return { profile, onboarded };
    if (onlyIf && !onlyIf(profile)) return { profile, onboarded };
    const asked = typeof patch === "function" ? patch(profile) : patch;
    const fields: ProfilePatch = { ...asked };
    const start = asked.studyStart;
    // An edit's PO moves from the stored start, also none (the newest PO is then the default, never a choice); first-start answers
    // leave it (a start tap moves it, `move`, and the completion checks it, `completeFirstStart`).
    const follows = move ?? (start && source === "edit" ? { from: profile.studyStart ?? null, to: start } : null);
    if (follows && !("programme" in asked) && profile.programme !== undefined) {
      const today = berlinToday(rt.deps.clock);
      const po = poForStart(profile.programme, follows.from, follows.to, today);
      const parts = movedParts(profile, follows.from, follows.to, today);
      if (parts) fields.parts = parts;
      if (po !== profile.programme) fields.programme = po;
    }
    if (move && Object.keys(fields).length === 0) return { profile, onboarded };
    // Programme, parts and track are one choice: written together, so no merge pairs one device's parts with another's programme.
    if ("programme" in fields || "track" in fields || "parts" in fields) {
      const programme = "programme" in fields ? fields.programme : profile.programme;
      const parts = "parts" in fields ? fields.parts : partsWith(profile, programme);
      const track = ("track" in fields ? fields.track : profile.track) ?? "open";
      const catalog = catalogOf({ ...(programme === undefined ? {} : { programme }), ...(parts ? { parts } : {}) });
      fields.programme = programme;
      fields.parts = parts;
      fields.track = track === "open" || catalog.tracks.some((one) => one.id === track) ? track : "open";
    }
    await writeProfileFields(tx, fields, source === "firstStart" ? stamper.provisional(tx, provisionalHeld(held, device)) : stamper.next(tx));
    return profileOf(await profileRow(tx));
  });
  rt.user = { ...rt.user, profile: stored.profile, onboarded: stored.onboarded };
  await followProgramme(rt);
}

/**
 * The picker's part step: the degree's parts with the student's pick (`withPart`), written only while the stored programme still is
 * the first part the step showed, so a programme another device chose meanwhile is never paired with this pick.
 */
export async function chooseParts(rt: Runtime, head: ProgrammeId, parts: readonly ProgrammeId[]): Promise<void> {
  await writeProfile(rt, { programme: head, parts }, "edit", (stored) => programmeOf(stored) === head);
}

/**
 * The Prüfungsordnung row's choice, a PO of the family the row showed: written only while the stored programme is of that family
 * and the stored start allows the PO (or it is already the student's). A family or start that sync brought meanwhile is then not
 * replaced by a choice made for the old one; the row shows the new state to choose from again.
 */
export async function choosePo(rt: Runtime, po: ProgrammeId): Promise<void> {
  await writeProfile(rt, { programme: po }, "edit", (stored) => {
    const family = familyOf(po);
    const held = programmeOf(stored);
    if (!family?.pos.some((one) => one.id === held)) return false;
    return po === held || poChoices(family, stored.studyStart, berlinToday(rt.deps.clock)).some((one) => one.id === po);
  });
}

export async function setModuleState(rt: Runtime, code: ModuleCode, patch: Partial<Omit<ModuleState, "code">>): Promise<void> {
  const next = await writeRows(rt, async (tx, at) => {
    const current = (await loadUserState(tx)).modules.find((m) => m.code === code) ?? { code, status: "open" as const };
    const state: ModuleState = { ...current, ...patch, code };
    // `undefined` in a patch clears the field (a grade removed): drop it so the stored JSON has no such key.
    for (const key of Object.keys(state) as (keyof ModuleState)[]) if (state[key] === undefined) delete state[key];
    await putModuleState(tx, state, at);
    return state;
  });
  rt.user = { ...rt.user, modules: [...rt.user.modules.filter((m) => m.code !== code), next].sort((a, b) => (a.code < b.code ? -1 : 1)) };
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
  await writeRows(rt, (tx, at) => putOwnCourse(tx, course, at));
  rt.user = { ...rt.user, courses: [...rt.user.courses.filter((c) => c.id !== course.id), course] };
  return course.id;
}

export async function deleteOwnCourse(rt: Runtime, id: string): Promise<void> {
  await writeRows(rt, (tx, at) => deleteOwnCourseRow(tx, id, at));
  rt.user = { ...rt.user, courses: rt.user.courses.filter((c) => c.id !== id) };
}

type EventStatePatch = { done?: boolean; hidden?: boolean; note?: string | null };

/** An event's state as stored, changed by `patch`, inside the caller's transaction. */
async function writeEventState(tx: SyncedTx, at: Stamp, eventId: string, patch: EventStatePatch): Promise<EventState> {
  const stored = (await loadUserState(tx)).eventStates.find((s) => s.eventId === eventId);
  const state: EventState = { ...(stored ?? { eventId, done: false, hidden: false }), updatedAt: at.at };
  if (patch.done !== undefined) state.done = patch.done;
  if (patch.hidden !== undefined) state.hidden = patch.hidden;
  if (patch.note === null || patch.note?.trim() === "") delete state.note;
  else if (patch.note !== undefined) state.note = patch.note;
  await putEventState(tx, state, at);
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
    await putOwnEvent(tx, event, at);
    return withNote ? writeEventState(tx, at, eventId, { note: input.note ?? null }) : null;
  });
  rt.user = { ...rt.user, ownEvents: [...rt.user.ownEvents.filter((e) => e.id !== eventId), event] };
  if (state) keepEventState(rt, state);
  return eventId;
}

export async function deleteOwnEvent(rt: Runtime, id: string): Promise<void> {
  await writeRows(rt, (tx, at) => deleteOwnEventRow(tx, id, at));
  rt.user = { ...rt.user, ownEvents: rt.user.ownEvents.filter((e) => e.id !== id) };
}

export async function setSeriesHidden(rt: Runtime, seriesId: string, hidden: boolean): Promise<void> {
  await writeRows(rt, (tx, at) => putHiddenSeries(tx, seriesId, hidden, at));
  const next = new Set(rt.user.hiddenSeries);
  if (hidden) next.add(seriesId);
  else next.delete(seriesId);
  rt.user = { ...rt.user, hiddenSeries: next };
}

export async function setGroupFollowed(rt: Runtime, groupId: string, follows: boolean): Promise<void> {
  await writeRows(rt, (tx, at) => putFollowedGroup(tx, groupId, follows, at));
  rt.user = { ...rt.user, follows: new Map([...rt.user.follows, [groupId, follows]]) };
}

export async function setTopicHidden(rt: Runtime, topic: EventTopic, hidden: boolean): Promise<void> {
  await writeRows(rt, (tx, at) => putHiddenTopic(tx, topic, hidden, at));
  const next = new Set(rt.user.hiddenTopics);
  if (hidden) next.add(topic);
  else next.delete(topic);
  rt.user = { ...rt.user, hiddenTopics: next };
}

/** The student's group of a course (`CourseGroups.key`); null forgets the choice. Their ILIAS group, if any, still wins. */
export async function chooseGroup(rt: Runtime, courseKey: string, seriesId: string | null): Promise<void> {
  await writeRows(rt, (tx, at) => (seriesId === null ? deleteGroupChoice(tx, courseKey, at) : putGroupChoice(tx, courseKey, seriesId, at)));
  const next = new Map(rt.user.groupChoices);
  if (seriesId === null) next.delete(courseKey);
  else next.set(courseKey, seriesId);
  rt.user = { ...rt.user, groupChoices: next };
}

export async function addTodo(rt: Runtime, input: { text: string; moduleCode?: ModuleCode; due?: IsoDate }): Promise<void> {
  const todo: Todo = {
    id: `todo-${randomId(rt.deps.random)}`,
    text: input.text.trim(),
    ...(input.moduleCode ? { moduleCode: input.moduleCode } : {}),
    ...(input.due ? { due: input.due } : {}),
    done: false,
  };
  // Last in the list as stored: a to-do another device added a moment ago keeps its place.
  await writeRows(rt, async (tx, at) => putTodo(tx, todo, (await loadUserState(tx)).todos.length, at));
  rt.user = { ...rt.user, todos: [...rt.user.todos.filter((t) => t.id !== todo.id), todo] };
}

/** A to-do as stored, done or not, inside the caller's transaction; null when there is none. */
export async function writeTodoDone(tx: SyncedTx, at: Stamp, id: string, done: boolean): Promise<Todo | null> {
  const todos = (await loadUserState(tx)).todos;
  const index = todos.findIndex((t) => t.id === id);
  const todo = todos[index];
  if (!todo) return null;
  const changed = { ...todo, done };
  await putTodo(tx, changed, index, at);
  return changed;
}

export const keepTodo = (rt: Runtime, next: Todo | null) => {
  if (next) rt.user = { ...rt.user, todos: rt.user.todos.map((t) => (t.id === next.id ? next : t)) };
};

export async function setTodoDone(rt: Runtime, id: string, done: boolean): Promise<void> {
  keepTodo(rt, await writeRows(rt, (tx, at) => writeTodoDone(tx, at, id, done)));
}

export async function deleteTodo(rt: Runtime, id: string): Promise<void> {
  await writeRows(rt, (tx, at) => deleteTodoRow(tx, id, at));
  rt.user = { ...rt.user, todos: rt.user.todos.filter((t) => t.id !== id) };
}
