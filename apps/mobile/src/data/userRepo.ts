/**
 * The student's study rows in `user_row` (`userRows.ts`): profile, module states, own courses, event states, own events, hidden
 * series, followed groups and hidden topics, to-dos, study-plan ticks and settings, own chapter lists. Each row is keyed by a stable
 * id; deletions are tombstones.
 */
import {
  normalizeOwnList,
  normalizePlanDay,
  normalizePlanSettings,
  ownListKey,
  type EventState,
  type EventTopic,
  type ModuleCode,
  type ModuleState,
  type SemesterName,
  type OwnCourse,
  type OwnList,
  type PlanDay,
  type PlanSettings,
  type StudyEvent,
  type StudyProfile,
  type TickRecord,
  type Todo,
} from "@studium-autopilot/core";
import { boardsOf, type StoredBoard } from "./boardRepo";
import type { Db } from "./db";
import { decodeProfile } from "./profileRow";
import type { Stamp } from "./stamp";
import type { SyncedTx } from "./syncedTx";
import { canteenIdOf, moduleStateOf, ownEventOf, todoOf } from "./rowShapes";
import { seenChangesOf } from "./seenChanges";
import {
  deleteRow,
  isRecord,
  liveRows,
  liveRowsByKind,
  placeInList,
  putRow,
  type RowEntry,
  type RowKind,
  type RowOrigin,
  type Write,
  type Written,
} from "./userRows";

export { byStudent, weighed, type Written } from "./userRows";

/**
 * A stored tick: a chapter or sub-chapter key and whether it is ticked. Rows written before chapter keys carried the semester
 * (09.11.2026) keep the chapter's number and title in `old`, so `moveOldTicks` can find their chapter once.
 */
export interface TickRow {
  key: string;
  moduleCode: ModuleCode;
  done: boolean;
  /** The row's stamp (`user_row.updated_at`). */
  updatedAt: number;
  /**
   * Who wrote the value and when it counts from (`Written`): a change an assistant sent before then leaves the row as it is
   * (`services/assistantChanges.ts`).
   */
  origin: RowOrigin;
  effectiveAt: number;
  old?: TickRecord;
}

/** What a tick write stores; the stamp comes from the write. */
export type TickWrite = Pick<TickRow, "key" | "moduleCode" | "done">;

export interface UserState {
  profile: StudyProfile;
  onboarded: boolean;
  modules: readonly ModuleState[];
  /** Courses the student entered for an `own` block (SQ courses, languages, credits from abroad). */
  courses: readonly OwnCourse[];
  eventStates: readonly EventState[];
  ownEvents: readonly StudyEvent[];
  hiddenSeries: ReadonlySet<string>;
  /** The student's choices among the groups of `quellen.json` (id → follows); a group without one follows the default. */
  follows: ReadonlyMap<string, boolean>;
  hiddenTopics: ReadonlySet<EventTopic>;
  /** The student's exercise or tutorial group per course (`CourseGroups.key` → series id), where ILIAS doesn't say. */
  groupChoices: ReadonlyMap<string, string>;
  todos: readonly Todo[];
  ticks: readonly TickRow[];
  /** The student's own chapter lists, of every module and semester (`ownList.ts`). */
  ownLists: readonly OwnList[];
  /** The study-plan settings; null until the student changes one (core's defaults apply). */
  planSettings: PlanSettings | null;
  /** Today's own study minutes ("Lernzeit heute"); a record of another day counts as none. */
  planDay: PlanDay | null;
  /** The canteen picked last on any of the student's devices, by its id; null: never picked. */
  canteen: string | null;
  /** The timetable's changes seen on any device: the change's id → how the session was then (`services/changes.ts`). */
  seenChanges: ReadonlySet<string>;
  /** The pages the student's assistant made, with what was recorded in them (`boardRepo.ts`). */
  boards: readonly StoredBoard[];
}

export { EMPTY_PROFILE } from "./profileRow";

/** Optional fields are stored as null by the migration from the typed tables; in memory they are absent. */
const optional = <K extends string, V>(key: K, value: V | null | undefined): { [P in K]?: V } =>
  (value === null || value === undefined ? {} : { [key]: value }) as { [P in K]?: V };

const records = (rows: readonly RowEntry[]): Record<string, unknown>[] => rows.map((row) => row.value).filter(isRecord);

/** To-dos keep the order they were added in (`position`), ties by id. */
const byPosition = <T>(rows: readonly { item: T; position: number }[]): T[] =>
  [...rows].sort((a, b) => a.position - b.position).map((row) => row.item);

function tickRow(row: RowEntry): TickRow[] {
  if (!isRecord(row.value)) return [];
  const t = row.value;
  return [
    {
      key: String(t.key),
      moduleCode: String(t.moduleCode),
      done: t.done === true,
      updatedAt: row.updatedAt,
      origin: row.origin,
      effectiveAt: row.effectiveAt,
      ...(typeof t.title === "string"
        ? {
            old: {
              moduleCode: String(t.moduleCode),
              number: String(t.number),
              title: t.title,
              ...(isRecord(t.parent)
                ? { parent: { number: String(t.parent.number), title: String(t.parent.title) } }
                : {}),
            },
          }
        : {}),
    },
  ];
}

/**
 * The tick rows as stored now: what an assistant's change and its undo decide on, read inside their transaction, never from the
 * copy in memory, which a write queued meanwhile may have left behind.
 */
export async function storedTicks(db: Db): Promise<TickRow[]> {
  return (await liveRows(db, "tick")).flatMap(tickRow);
}

/** The plan settings row as stored now (null without one), with who wrote it and when it counts from; read as `storedTicks` is. */
export async function storedPlanSettings(db: Db): Promise<{ settings: PlanSettings | null; written: Written | null }> {
  const row = (await liveRows(db, "setting")).find((entry) => entry.key === "studyPlan");
  return row
    ? { settings: normalizePlanSettings(row.value), written: { origin: row.origin, at: row.effectiveAt } }
    : { settings: null, written: null };
}

/** Every kind in one read (`liveRowsByKind`): one state of the table, never kinds from before and after another device's merge. */
export async function loadUserState(db: Db): Promise<UserState> {
  const rows = await liveRowsByKind(db);
  const of = (kind: RowKind) => rows.get(kind) ?? [];
  const [profileRows, modules, courses, states, own, hidden, follows, topics, choices, todos, ticks, settings, lists] =
    (
      [
        "profile",
        "module",
        "keySkillCourse",
        "eventState",
        "ownEvent",
        "hiddenSeries",
        "followedGroup",
        "hiddenTopic",
        "groupChoice",
        "todo",
        "tick",
        "setting",
        "chapterList",
      ] as const
    ).map(of);
  const { profile, onboarded } = decodeProfile(records(profileRows ?? [])[0]);
  const setting = new Map((settings ?? []).map((row) => [row.key, row.value]));
  const oldMinutes = setting.get("dailyMinutes");
  return {
    profile,
    onboarded,
    modules: (modules ?? []).flatMap((row) => moduleStateOf(row.value) ?? []),
    // Rows written before own courses had a block are SQ courses; without `block` they count in the track's first own block.
    courses: records(courses ?? []).map((c): OwnCourse => ({
      id: String(c.id),
      title: typeof c.title === "string" ? c.title : "",
      ects: Number(c.ects),
      passed: c.passed === true,
      ...optional("grade", typeof c.grade === "number" ? c.grade : null),
      ...optional("block", typeof c.block === "string" ? c.block : null),
    })),
    eventStates: (states ?? []).flatMap((row): EventState[] => {
      if (!isRecord(row.value)) return [];
      const s = row.value;
      return [
        {
          eventId: row.key,
          done: s.done === true,
          hidden: s.hidden === true,
          ...optional("note", s.note as string | null),
          updatedAt: row.updatedAt,
        },
      ];
    }),
    ownEvents: (own ?? []).flatMap((row) => ownEventOf(row.value) ?? []),
    hiddenSeries: new Set((hidden ?? []).filter((row) => row.value === true).map((row) => row.key)),
    follows: new Map(
      (follows ?? []).filter((row) => typeof row.value === "boolean").map((row) => [row.key, row.value === true]),
    ),
    hiddenTopics: new Set((topics ?? []).filter((row) => row.value === true).map((row) => row.key as EventTopic)),
    groupChoices: new Map(
      (choices ?? []).flatMap((row) => (typeof row.value === "string" ? [[row.key, row.value] as const] : [])),
    ),
    todos: byPosition((todos ?? []).flatMap((row) => todoOf(row.value) ?? [])),
    ticks: (ticks ?? []).flatMap(tickRow),
    ownLists: (lists ?? []).flatMap((row) => {
      const list = normalizeOwnList(row.value);
      return list ? [list] : [];
    }),
    // Until 09.11.2026 one number held the study minutes of every day.
    planSettings: setting.has("studyPlan")
      ? normalizePlanSettings(setting.get("studyPlan"))
      : typeof oldMinutes === "number"
        ? normalizePlanSettings({ minutes: Array.from({ length: 7 }, () => oldMinutes) })
        : null,
    planDay: normalizePlanDay(setting.get("planDay")),
    canteen: canteenIdOf(setting.get("canteen")),
    seenChanges: seenChangesOf(setting.get("seenChanges")),
    boards: boardsOf(of("board"), of("boardEntry")),
  };
}

export async function putModuleState(db: SyncedTx, state: ModuleState, at: Stamp): Promise<void> {
  await putRow(db, "module", state.code, state, at);
}

/** Own courses keep the row kind they had as SQ courses, so older rows and sync partners need nothing new. */
export async function putOwnCourse(db: SyncedTx, course: OwnCourse, at: Stamp): Promise<void> {
  await putRow(db, "keySkillCourse", course.id, course, at);
}

export async function deleteOwnCourse(db: SyncedTx, id: string, at: Stamp): Promise<void> {
  await deleteRow(db, "keySkillCourse", id, at);
}

/** `state.updatedAt` is the row's stamp; the caller sets both from the same `at`. */
export async function putEventState(db: SyncedTx, state: EventState, at: Stamp): Promise<void> {
  await putRow(
    db,
    "eventState",
    state.eventId,
    { done: state.done, hidden: state.hidden, ...optional("note", state.note) },
    at,
  );
}

/**
 * An own event. One that only became a deadline keeps the end it had in its row, where `ownEventOf` leaves it out: taking it away
 * would be an edit of the times, over another device's that moved it.
 */
export async function putOwnEvent(db: SyncedTx, event: StudyEvent, at: Stamp): Promise<void> {
  const held = event.category === "deadline" && event.endMinute === undefined ? await ownEventRow(db, event.id) : null;
  const same = held !== null && held.start === event.start && held.startMinute === event.startMinute;
  const value = same && typeof held.endMinute === "number" ? { ...event, endMinute: held.endMinute } : event;
  await putRow(db, "ownEvent", event.id, value, at);
}

async function ownEventRow(db: Db, id: string): Promise<Record<string, unknown> | null> {
  const value = (await liveRows(db, "ownEvent")).find((row) => row.key === id)?.value;
  return isRecord(value) ? value : null;
}

export async function deleteOwnEvent(db: SyncedTx, id: string, at: Stamp): Promise<void> {
  await deleteRow(db, "ownEvent", id, at);
}

export async function putHiddenSeries(db: SyncedTx, seriesId: string, hidden: boolean, at: Stamp): Promise<void> {
  await putRow(db, "hiddenSeries", seriesId, hidden, at);
}

export async function putFollowedGroup(db: SyncedTx, groupId: string, follows: boolean, at: Stamp): Promise<void> {
  await putRow(db, "followedGroup", groupId, follows, at);
}

/** The group follows its default again. */
export async function deleteFollowedGroup(db: SyncedTx, groupId: string, at: Stamp): Promise<void> {
  await deleteRow(db, "followedGroup", groupId, at);
}

export async function putHiddenTopic(db: SyncedTx, topic: EventTopic, hidden: boolean, at: Stamp): Promise<void> {
  await putRow(db, "hiddenTopic", topic, hidden, at);
}

export async function putGroupChoice(db: SyncedTx, courseKey: string, seriesId: string, at: Stamp): Promise<void> {
  await putRow(db, "groupChoice", courseKey, seriesId, at);
}

export async function deleteGroupChoice(db: SyncedTx, courseKey: string, at: Stamp): Promise<void> {
  await deleteRow(db, "groupChoice", courseKey, at);
}

/** A to-do as it is now: one in the list keeps its place, a new one goes last (`placeInList`). */
export async function putTodo(db: SyncedTx, todo: Todo, at: Stamp): Promise<void> {
  await putRow(db, "todo", todo.id, { ...todo, position: await placeInList(db, "todo", todo.id) }, at);
}

export async function deleteTodo(db: SyncedTx, id: string, at: Stamp): Promise<void> {
  await deleteRow(db, "todo", id, at);
}

/** Returns whether it wrote (`putRow`). */
export function putTick(db: SyncedTx, tick: TickWrite, at: Stamp, write: Write): Promise<boolean> {
  return putRow(db, "tick", tick.key, { key: tick.key, moduleCode: tick.moduleCode, done: tick.done }, at, write);
}

export async function deleteTick(db: SyncedTx, key: string, at: Stamp): Promise<void> {
  await deleteRow(db, "tick", key, at);
}

/** One own chapter list per module and semester, under "B200:SS 2027". */
export async function putOwnList(db: SyncedTx, list: OwnList, at: Stamp): Promise<void> {
  await putRow(db, "chapterList", ownListKey(list.moduleCode, list.semester), list, at);
}

export async function deleteOwnList(
  db: SyncedTx,
  moduleCode: ModuleCode,
  semester: SemesterName,
  at: Stamp,
): Promise<void> {
  await deleteRow(db, "chapterList", ownListKey(moduleCode, semester), at);
}

/** Returns whether it wrote (`putRow`). */
export function putUserSetting(
  db: SyncedTx,
  key: "studyPlan" | "planDay" | "canteen",
  value: unknown,
  at: Stamp,
  write: Write,
): Promise<boolean> {
  return putRow(db, "setting", key, value, at, write);
}
