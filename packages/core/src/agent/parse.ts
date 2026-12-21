/**
 * Reads an agent snapshot as the server receives it. A snapshot of another version, or one that doesn't match the contract,
 * says so with the path of the first problem: the server then tells the agent the data can't be read, never answers from half a
 * snapshot. The server checks on every request, inside a CPU budget of a few milliseconds, so this is a single pass that
 * allocates only on failure (valibot took 2–7 ms on a 150 KB snapshot). Fields beyond the contract are left alone: readers pick
 * the fields they know, so a newer app adding one within v1 still reads.
 */
import { PART_ROLES } from "../study/rules/types";
import { isSemesterName } from "../study/semester/semesterName";
import { isChapterIdSegment } from "../studyPlan/keys";
import { isIsoDate } from "../time/isoDate";
import {
  AGENT_PLAN_MODULE_ROWS,
  AGENT_PLAN_NUMBER_CHARS,
  AGENT_PLAN_ROWS,
  AGENT_PLAN_TITLE_CHARS,
  AGENT_SNAPSHOT_VERSION,
  type AgentPlan,
  type AgentPlanChapter,
  type AgentPlanModule,
  type AgentSnapshot,
} from "./types";

/** Null when the value fits, else the path to the first problem (innermost last). */
type Check = (value: unknown) => (string | number)[] | null;

const is = (test: (value: unknown) => boolean): Check => (value) => (test(value) ? null : []);
const text = is((value) => typeof value === "string");
const number = is((value) => typeof value === "number" && Number.isFinite(value));
const flag = is((value) => typeof value === "boolean");
const yes = is((value) => value === true);
const date = is(isIsoDate);
const minute = is((value) => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 1440);
const instant = is((value) => typeof value === "number" && Number.isInteger(value) && value >= 0);
const oneOf = (...values: string[]): Check => {
  const allowed = new Set(values);
  return is((value) => typeof value === "string" && allowed.has(value));
};
const optional = (check: Check): Check => (value) => (value === undefined ? null : check(value));
const nullable = (check: Check): Check => (value) => (value === null ? null : check(value));
const list = (check: Check): Check => (value) => {
  if (!Array.isArray(value)) return [];
  for (let i = 0; i < value.length; i++) {
    const problem = check(value[i]);
    if (problem) return [i, ...problem];
  }
  return null;
};
const shape = (fields: Readonly<Record<string, Check>>): Check => {
  const entries = Object.entries(fields);
  return (value) => {
    if (typeof value !== "object" || value === null || Array.isArray(value)) return [];
    for (const [key, check] of entries) {
      const problem = check((value as Record<string, unknown>)[key]);
      if (problem) return [key, ...problem];
    }
    return null;
  };
};

const courseKind = oneOf("lecture", "exercise", "tutorial", "seminar", "other");
const slot = shape({ start: minute, end: minute, room: optional(text), cancelled: flag });

const lesson = shape({
  date,
  start: minute,
  end: minute,
  module: optional(text),
  title: text,
  kind: courseKind,
  group: optional(text),
  room: optional(text),
  online: flag,
  status: oneOf("normal", "changed", "cancelled", "extra"),
  usual: optional(shape({ room: optional(text), start: minute, end: minute })),
  cancelledBy: optional(oneOf("break", "source")),
  unofficial: optional(shape({ status: oneOf("cancelled", "changed"), start: optional(minute), end: optional(minute), room: optional(text) })),
  source: oneOf("alma", "central", "own"),
  link: optional(text),
});

const change = shape({
  kind: oneOf("cancelled", "reinstated", "moved", "added"),
  date,
  module: optional(text),
  title: text,
  courseKind,
  before: optional(slot),
  after: slot,
});

const agentDate = shape({
  id: text,
  kind: oneOf("deadline", "exam", "registration", "event"),
  title: text,
  date,
  endDate: optional(date),
  start: optional(minute),
  end: optional(minute),
  place: optional(text),
  module: optional(text),
  source: oneOf("central", "ilias", "own"),
  estimated: flag,
  unofficial: optional(yes),
  peerFeedback: optional(yes),
  done: flag,
  registration: optional(
    shape({
      opens: optional(date),
      opensAt: optional(minute),
      closes: optional(date),
      closesAt: optional(minute),
      phase: oneOf("upcoming", "open", "closed"),
      registered: flag,
    }),
  ),
  exam: optional(shape({ sitting: oneOf("main", "resit"), interimTest: flag })),
  info: optional(text),
  link: optional(text),
});

const module = shape({
  code: text,
  name: text,
  ects: number,
  status: oneOf("open", "planned", "registered", "running", "passed", "failed", "recognised"),
  inPlan: flag,
  grade: optional(number),
  points: optional(number),
  attempt: optional(number),
  semester: optional(text),
  countsIn: optional(text),
});

const outlook = oneOf("none", "needs", "safe", "unreachable", "reached", "missed");

const progress = shape({
  ects: shape({ earned: number, total: number, blocks: list(shape({ name: text, earned: number, min: number, max: number })) }),
  grade: shape({
    current: nullable(number),
    groups: list(shape({ weight: number, ects: number, mean: nullable(number), points: optional(number) })),
    target: optional(number),
    outlook,
    needs: optional(number),
    partsMissing: optional(list(oneOf(...PART_ROLES))),
    points: optional(shape({ current: nullable(number), target: optional(number), outlook, needs: optional(number) })),
    mixedScales: optional(yes),
    parts: optional(list(shape({ name: text, grade: optional(number), points: optional(number), ects: number }))),
  }),
  orientation: nullable(shape({ met: flag, ects: number, required: number, deadline: date, kind: optional(oneOf("orientationExam", "moduleDeadline")) })),
  areas: nullable(list(shape({ name: text, ects: number, min: number, max: number, state: oneOf("empty", "ok", "outOfRange") }))),
  milestones: list(shape({ kind: text, date, done: nullable(flag), past: flag, estimated: flag })),
});

const share = (value: unknown) => value === 60 || value === 70 || value === 80;
const shareOf = is(share);
const fraction = is((value) => typeof value === "number" && value >= 0 && value <= 1);
const rowTitle = is((value) => typeof value === "string" && value.length <= AGENT_PLAN_TITLE_CHARS);
const rowNumber = is((value) => typeof value === "string" && value.length > 0 && value.length <= AGENT_PLAN_NUMBER_CHARS);
const segment = is(isChapterIdSegment);
const planPart = shape({ id: text, number: optional(rowNumber), title: rowTitle, understood: optional(yes) });
const planChapter = shape({
  id: segment,
  number: optional(rowNumber),
  title: rowTitle,
  understood: optional(yes),
  parts: optional(list(planPart)),
  partsLeftOut: optional(is((value) => typeof value === "number" && Number.isInteger(value) && value > 0)),
});

/** Rows of one module: ids unique, a sub-chapter's under its chapter's, and only the last chapters without their sub-chapters. */
const chapterList: Check = (value) => {
  const problem = list(planChapter)(value);
  if (problem) return problem;
  const chapters = value as readonly AgentPlanChapter[];
  const ids = new Set<string>();
  let leftOut = false;
  for (let i = 0; i < chapters.length; i++) {
    const chapter = chapters[i]!;
    if (ids.has(chapter.id)) return [i, "id"];
    ids.add(chapter.id);
    if (chapter.parts && (leftOut || chapter.partsLeftOut !== undefined)) return [i, "parts"];
    leftOut ||= chapter.partsLeftOut !== undefined;
    const parts = chapter.parts ?? [];
    for (let j = 0; j < parts.length; j++) {
      const id = parts[j]!.id;
      const own = id.slice(chapter.id.length + 1);
      if (!id.startsWith(`${chapter.id}/`) || !isChapterIdSegment(own) || ids.has(id)) return [i, "parts", j, "id"];
      ids.add(id);
    }
  }
  return null;
};

const rowsOf = (planned: AgentPlanModule) => (planned.chapterList ?? []).reduce((sum, chapter) => sum + 1 + (chapter.parts?.length ?? 0), 0);

const PLAN_FIELDS = ["target", "exam", "examEstimated", "progress", "expected", "chapterList", "chaptersLeftOut"] as const;
const planFields = shape({
  semester: is(isSemesterName),
  target: date,
  exam: date,
  examEstimated: flag,
  progress: fraction,
  expected: fraction,
  chapterList: optional(chapterList),
  chaptersLeftOut: optional(yes),
});
const planModuleBase = shape({
  code: text,
  chapters: number,
  understood: number,
  thisWeek: number,
  status: oneOf("ahead", "on_track", "behind", "waiting", "pre_learn", "preparation", "done", "exam_past"),
  next: list(text),
});

/** The plan fields (consent 3) come together, with exactly one of the rows and `chaptersLeftOut`, every chapter in the rows. */
const planModule: Check = (value) => {
  const problem = planModuleBase(value);
  if (problem) return problem;
  const planned = value as AgentPlanModule;
  if (planned.semester === undefined) {
    const stray = PLAN_FIELDS.find((key) => planned[key] !== undefined);
    return stray ? [stray] : null;
  }
  const fields = planFields(value);
  if (fields) return fields;
  if ((planned.chapterList === undefined) === (planned.chaptersLeftOut === undefined)) return ["chapterList"];
  if (planned.chapterList && planned.chapterList.length !== planned.chapters) return ["chapterList"];
  return rowsOf(planned) > AGENT_PLAN_MODULE_ROWS ? ["chapterList"] : null;
};

const planShape = shape({
  today: shape({
    date,
    minutes: number,
    picks: list(shape({ kind: oneOf("chapter", "todo"), module: optional(text), title: text, pages: optional(text), minutes: number })),
  }),
  modules: list(planModule),
  settings: optional(shape({ share: nullable(shareOf), used: shareOf })),
});

/**
 * Every module carries the plan fields or none does, the share setting comes exactly with them, a chosen share is the one in
 * effect, and the rows of all modules together stay within `AGENT_PLAN_ROWS`. Left to the builder: that a chapter without
 * `parts` and `partsLeftOut` has no sub-chapters, and that the counts (`understood`, `progress`) agree with the rows' ticks.
 */
const plan: Check = (value) => {
  const problem = planShape(value);
  if (problem) return problem;
  const { modules, settings } = value as AgentPlan;
  const withFields = modules[0]?.semester !== undefined;
  const mixed = modules.findIndex((planned) => (planned.semester !== undefined) !== withFields);
  if (mixed >= 0) return ["modules", mixed, "semester"];
  if (withFields !== (settings !== undefined)) return ["settings"];
  if (settings && settings.share !== null && settings.used !== settings.share) return ["settings", "used"];
  return modules.reduce((sum, planned) => sum + rowsOf(planned), 0) > AGENT_PLAN_ROWS ? ["modules"] : null;
};

const ratings = shape({ total: number, correct: number });
const deckStats = shape({
  cards: shape({ new: number, learning: number, young: number, mature: number, suspended: number, paused: number }),
  ratings: shape({ days7: ratings, days30: ratings }),
  recall: ratings,
  leeches: number,
  lastDay: optional(date),
});

const cards = shape({
  due: shape({ new: number, review: number, learning: number }),
  // `paused` and `stats` came with deck statistics: an app before them sends neither; `id` with deck deletion.
  decks: list(shape({ id: optional(text), name: text, module: optional(text), due: number, paused: optional(yes), stats: optional(deckStats) })),
});

const pageRange = is((value) => Array.isArray(value) && value.length === 2 && value.every((page) => typeof page === "number"));
const documents = shape({
  files: list(
    shape({ title: text, module: optional(text), folder: text, kind: oneOf("new", "new_version"), changedPages: optional(list(pageRange)), date, link: optional(text) }),
  ),
  items: list(shape({ kind: text, title: text, module: optional(text), date, link: optional(text) })),
  coursePages: list(shape({ course: text, module: optional(text), excerpt: text, date, link: optional(text) })),
});

const snapshot = shape({
  builtAt: instant,
  today: date,
  profile: shape({ programme: shape({ id: text, name: text }), studySemester: nullable(number), track: nullable(text) }),
  status: shape({
    lastRefreshAt: nullable(instant),
    problem: nullable(oneOf("offline", "vpn-required", "ilias-changed", "alma-changed", "login-rejected", "login-paused", "login-interactive", "rate-limited", "server", "storage-full")),
    uniLogin: oneOf("none", "checking", "verified", "rejected", "paused", "interactive"),
  }),
  modules: list(module),
  lessons: list(lesson),
  changes: list(change),
  dates: list(agentDate),
  progress,
  todos: list(shape({ text, module: optional(text), due: optional(date), done: flag })),
  plan: nullable(plan),
  cards: nullable(cards),
  documents: nullable(documents),
  omitted: optional(list(oneOf("plan", "cards", "documents"))),
});

export type AgentSnapshotRead =
  | { kind: "ok"; snapshot: AgentSnapshot }
  /** Written by an app with another contract version: the server names it and the app's next upload fixes it. */
  | { kind: "unsupported-version"; version: unknown }
  /** Not the contract: the path of the first problem, never the data. */
  | { kind: "invalid"; path: string };

export function parseAgentSnapshot(json: unknown): AgentSnapshotRead {
  if (typeof json !== "object" || json === null || Array.isArray(json)) return { kind: "invalid", path: "" };
  const version = (json as { v?: unknown }).v;
  if (version !== AGENT_SNAPSHOT_VERSION) return { kind: "unsupported-version", version };
  const problem = snapshot(json);
  return problem ? { kind: "invalid", path: problem.join(".") } : { kind: "ok", snapshot: json as AgentSnapshot };
}
