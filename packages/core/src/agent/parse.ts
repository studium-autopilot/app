/**
 * Reads an agent snapshot as the server receives it. A snapshot of another version, or one that doesn't match the contract,
 * says so with the path of the first problem: the server then tells the agent the data can't be read, never answers from half a
 * snapshot. The server checks on every request, inside a CPU budget of a few milliseconds, so this is a single pass that
 * allocates only on failure (valibot took 2–7 ms on a 150 KB snapshot). Fields beyond the contract are left alone: readers pick
 * the fields they know, so a newer app adding one within v1 still reads.
 */

import { PART_ROLES } from "../study/rules/types";
import { AGENT_SNAPSHOT_VERSION, type AgentSnapshot } from "./types";

/** Null when the value fits, else the path to the first problem (innermost last). */
import {
  date,
  flag,
  instant,
  is,
  list,
  minute,
  nullable,
  number,
  oneOf,
  optional,
  shape,
  text,
  yes,
} from "./parseCombinators";
import { plan } from "./parsePlan";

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
  unofficial: optional(
    shape({
      status: oneOf("cancelled", "changed"),
      start: optional(minute),
      end: optional(minute),
      room: optional(text),
    }),
  ),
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
const orientationKind = oneOf("orientationExam", "moduleDeadline");
const orientationPart = shape({
  name: text,
  met: flag,
  ects: number,
  required: number,
  deadline: date,
  kind: orientationKind,
});

const progress = shape({
  ects: shape({
    earned: number,
    total: number,
    blocks: list(shape({ name: text, earned: number, min: number, max: number })),
  }),
  grade: shape({
    current: nullable(number),
    groups: list(shape({ weight: number, ects: number, mean: nullable(number), points: optional(number) })),
    target: optional(number),
    outlook,
    needs: optional(number),
    partsMissing: optional(list(oneOf(...PART_ROLES))),
    points: optional(shape({ current: nullable(number), target: optional(number), outlook, needs: optional(number) })),
    mixedScales: optional(yes),
    parts: optional(
      list(
        shape({
          name: text,
          grade: optional(number),
          points: optional(number),
          weight: optional(number),
          ects: number,
        }),
      ),
    ),
  }),
  orientation: nullable(
    shape({
      met: flag,
      ects: number,
      required: number,
      deadline: date,
      kind: optional(orientationKind),
      parts: optional(list(orientationPart)),
    }),
  ),
  areas: nullable(
    list(shape({ name: text, ects: number, min: number, max: number, state: oneOf("empty", "ok", "outOfRange") })),
  ),
  milestones: list(
    shape({ kind: text, part: optional(text), date, done: nullable(flag), past: flag, estimated: flag }),
  ),
});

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
  streak: optional(number),
  forecast: optional(list(number)),
  // `paused` and `stats` came with deck statistics: an app before them sends neither; `id` with deck deletion.
  decks: list(
    shape({
      id: optional(text),
      name: text,
      module: optional(text),
      due: number,
      paused: optional(yes),
      stats: optional(deckStats),
    }),
  ),
});

const pageRange = is(
  (value) => Array.isArray(value) && value.length === 2 && value.every((page) => typeof page === "number"),
);
const documents = shape({
  files: list(
    shape({
      title: text,
      module: optional(text),
      folder: text,
      kind: oneOf("new", "new_version"),
      changedPages: optional(list(pageRange)),
      date,
      link: optional(text),
    }),
  ),
  items: list(shape({ kind: text, title: text, module: optional(text), date, link: optional(text) })),
  coursePages: list(shape({ course: text, module: optional(text), excerpt: text, date, link: optional(text) })),
});

const record = is((value) => typeof value === "object" && value !== null && !Array.isArray(value));
// The layout's form is checked where a tool reads one (`readBoard`): one of a newer app must not make the whole snapshot unreadable.
const board = shape({
  layout: shape({ id: text, title: text }),
  state: oneOf("offered", "on"),
  entries: number,
  figures: list(shape({ label: text, over: optional(text), value: nullable(number) })),
  latest: list(shape({ log: text, date, values: record })),
  ticked: optional(list(text)),
});

const days = shape({ from: date, to: date });
const snapshot = shape({
  builtAt: instant,
  today: date,
  profile: shape({
    programme: shape({ id: text, name: text }),
    studySemester: nullable(number),
    track: nullable(text),
  }),
  status: shape({
    lastRefreshAt: nullable(instant),
    problem: nullable(
      oneOf(
        "offline",
        "vpn-required",
        "ilias-changed",
        "alma-changed",
        "login-rejected",
        "login-paused",
        "login-interactive",
        "rate-limited",
        "server",
        "storage-full",
      ),
    ),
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
  boards: optional(list(board)),
  omitted: optional(list(oneOf("plan", "cards", "documents"))),
  known: optional(shape({ lessons: days, dates: days })),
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
