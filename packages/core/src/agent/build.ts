/**
 * Builds the agent snapshot after a refresh, as `widgetSnapshot` does for the widgets: the timetable around today, its open
 * changes, dates, study results and to-dos from the core data; plan, flashcards and documents come in already shaped by the app,
 * and a builder without the app's state leaves them out (`omitted`). Every ILIAS text passes `withoutPassword` here, whoever
 * shaped it, so no join password reaches a server.
 */
import type { UnofficialHint } from "../events/types";
import type { SessionChange, SessionSlot } from "../sources/timetableChanges";
import { shownChanges } from "../sources/timetableChanges";
import { mayContainPassword, withoutPassword } from "../sources/password";
import type { StudyData } from "../study/data";
import { entriesBetween, type Timetable, type TimetableEntry } from "../study/timetable/sessions";
import type { Todo } from "../studyPlan/today";
import { toBerlin, type Clock } from "../time/berlin";
import { addDays, type IsoDate } from "../time/isoDate";
import { truncate } from "../text";
import { agentDates } from "./dates";
import { agentModules, agentProfile, agentProgress } from "./progress";
import type { AgentBoard } from "./boardTypes";
import {
  AGENT_EXCERPT_CHARS,
  AGENT_REACH,
  AGENT_SNAPSHOT_VERSION,
  DONE_TODO_DAYS,
  type AgentAppPart,
  type AgentCards,
  type AgentChange,
  type AgentDocuments,
  type AgentLesson,
  type AgentPlan,
  type AgentReach,
  type AgentSlot,
  type AgentSnapshot,
  type AgentSpan,
  type AgentStatus,
  type AgentTodo,
  type AgentUnofficial,
} from "./types";

export interface AgentSnapshotInput {
  study: StudyData;
  /** The merged timetable the screens show, hidden series included as `hiddenSeries`. */
  timetable: Timetable;
  /** The open timetable changes the app keeps (`sessionChanges`). */
  changes: readonly SessionChange[];
  todos: readonly Todo[];
  status: AgentStatus;
  /** The app's parts, null where the student has none; left out by a builder without the app's state (the demo off the device). */
  plan?: AgentPlan | null;
  cards?: AgentCards | null;
  documents?: AgentDocuments | null;
  /** The student's own pages, once their consent names them. */
  boards?: readonly AgentBoard[];
}

const APP_PARTS: readonly AgentAppPart[] = ["plan", "cards", "documents"];

/** The chat's word as the screens show it: a cancellation says only that, else the time and room it gives (`unofficialWords`). */
const unofficial = (hint: UnofficialHint): AgentUnofficial =>
  hint.cancelled
    ? { status: "cancelled" }
    : {
        status: "changed",
        ...(hint.startMinute !== undefined ? { start: hint.startMinute } : {}),
        ...(hint.endMinute !== undefined ? { end: hint.endMinute } : {}),
        ...(hint.room !== undefined ? { room: hint.room } : {}),
      };

/** A timetable entry as the agent reads it. */
export function agentLesson({ session, series }: TimetableEntry): AgentLesson {
  return {
    date: session.date,
    start: session.startMinute,
    end: session.endMinute,
    ...(series.moduleCode !== undefined ? { module: series.moduleCode } : {}),
    title: series.title,
    kind: series.kind,
    ...(series.group !== undefined ? { group: series.group } : {}),
    ...(session.room !== undefined ? { room: session.room } : {}),
    online: session.online,
    status: session.status,
    ...(session.usual
      ? {
          usual: {
            ...(session.usual.room !== undefined ? { room: session.usual.room } : {}),
            start: session.usual.startMinute,
            end: session.usual.endMinute,
          },
        }
      : {}),
    ...(session.cancelledBy !== undefined ? { cancelledBy: session.cancelledBy } : {}),
    ...(session.unofficial ? { unofficial: unofficial(session.unofficial) } : {}),
    source: series.source,
    ...(series.sourceUrl !== undefined ? { link: series.sourceUrl } : {}),
  };
}

const slot = (value: SessionSlot): AgentSlot => ({
  start: value.startMinute,
  end: value.endMinute,
  ...(value.room !== undefined ? { room: value.room } : {}),
  cancelled: value.cancelled,
});

function agentChanges(open: readonly SessionChange[], timetable: Timetable, today: IsoDate): AgentChange[] {
  const titles = new Map(timetable.series.map((series) => [series.id, series.title]));
  return shownChanges(
    open.filter((change) => change.date >= today),
    timetable,
  ).map((change) => ({
    kind: change.kind,
    date: change.date,
    ...(change.moduleCode !== undefined ? { module: change.moduleCode } : {}),
    title: titles.get(change.seriesId) ?? change.moduleCode ?? "",
    courseKind: change.courseKind,
    ...(change.before ? { before: slot(change.before) } : {}),
    after: slot(change.after),
  }));
}

/** Open to-dos, and done ones whose due date lies at most `DONE_TODO_DAYS` back (a to-do keeps no time of ticking). */
function agentTodos(todos: readonly Todo[], today: IsoDate): AgentTodo[] {
  const since = addDays(today, -DONE_TODO_DAYS);
  return todos
    .filter((todo) => !todo.done || (todo.due !== undefined && todo.due >= since))
    .map((todo) => ({
      text: todo.text,
      ...(todo.moduleCode !== undefined ? { module: todo.moduleCode } : {}),
      ...(todo.due !== undefined ? { due: todo.due } : {}),
      done: todo.done,
    }));
}

/**
 * Page text line by line without passwords. A line with a marker also takes the rest of its paragraph (up to a blank line) with
 * it: the password itself is often on the next line ("Passwort:" then "Igel42").
 */
function withoutPasswordLines(text: string): string {
  const out: string[] = [];
  let skipping = false;
  for (const line of text.split("\n")) {
    if (!line.trim()) {
      skipping = false;
      continue;
    }
    if (skipping) continue;
    if (mayContainPassword(line)) skipping = true;
    const clean = withoutPassword(line);
    if (clean) out.push(clean);
  }
  return out.join("\n");
}

/** ILIAS titles, folder names and page text, whoever shaped them, lose a course password; a title that is nothing else goes. */
function cleanDocuments(documents: AgentDocuments): AgentDocuments {
  const clean = (text: string) => withoutPassword(text);
  return {
    files: documents.files
      .map((file) => ({ ...file, title: clean(file.title), folder: clean(file.folder) }))
      .filter((file) => file.title !== ""),
    items: documents.items.map((item) => ({ ...item, title: clean(item.title) })).filter((item) => item.title !== ""),
    coursePages: documents.coursePages.map((page) => ({
      ...page,
      course: clean(page.course),
      excerpt: truncate(withoutPasswordLines(page.excerpt), AGENT_EXCERPT_CHARS),
    })),
  };
}

/** The days a snapshot's lessons and dates cover; an app before `known` covers the narrow reach. */
export function agentKnown({
  known,
  today,
}: Pick<AgentSnapshot, "known" | "today">): NonNullable<AgentSnapshot["known"]> {
  return known ?? knownDays(today, "narrow");
}

function knownDays(today: IsoDate, reach: AgentReach): NonNullable<AgentSnapshot["known"]> {
  const days = ({ before, after }: AgentSpan) => ({ from: addDays(today, -before), to: addDays(today, after) });
  return { lessons: days(AGENT_REACH[reach].lessons), dates: days(AGENT_REACH[reach].dates) };
}

/** `reach`: how far its lessons and dates go (`fitSnapshot` narrows a snapshot too large for the server). */
export function agentSnapshot(input: AgentSnapshotInput, clock: Clock, reach: AgentReach = "wide"): AgentSnapshot {
  const builtAt = clock.now();
  const today = toBerlin(builtAt).date;
  const { study, timetable } = input;
  const omitted = APP_PARTS.filter((part) => input[part] === undefined);
  const known = knownDays(today, reach);
  return {
    v: AGENT_SNAPSHOT_VERSION,
    builtAt,
    today,
    profile: agentProfile(study, today),
    status: input.status,
    modules: agentModules(study),
    lessons: entriesBetween(timetable, known.lessons.from, known.lessons.to).map(agentLesson),
    changes: agentChanges(input.changes, timetable, today),
    dates: agentDates(study, today, known.dates),
    progress: agentProgress(study, today),
    todos: agentTodos(input.todos, today),
    plan: input.plan ?? null,
    cards: input.cards ?? null,
    documents: input.documents ? cleanDocuments(input.documents) : null,
    ...(input.boards ? { boards: input.boards } : {}),
    ...(omitted.length ? { omitted } : {}),
    known,
  };
}
