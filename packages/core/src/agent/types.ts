/**
 * AgentSnapshot v1: what the app uploads for the student's AI connector (docs/connector.md). It is derived data, built on the
 * device after a refresh like the widgets' snapshot, so the server only filters and formats and never disagrees with the app.
 * Times are Berlin wall time (`IsoDate`, minutes after midnight); instants are ms since 1970. ILIAS text has lost course
 * passwords. Left out on purpose: mail, notes, flashcard text (decks carry their name and counts only), document contents, the uni
 * user name and feed links. The cohort's unofficial word (central `inoffiziell`) sits beside the official fields, marked, as the
 * screens show it.
 */
import type { CourseKind, EventSource, SessionSource } from "../events/types";
import type { ModuleCode } from "../moduleCode";
import type { SessionChangeKind } from "../sources/timetableChanges";
import type { ModuleStatus } from "../study/plan/status";
import type { OrientationKind, PartRole } from "../study/rules/types";
import type { SemesterName } from "../study/semester/semesterName";
import type { IsoDate } from "../time/isoDate";

export const AGENT_SNAPSHOT_VERSION = 1;

/** The app's refresh problems (`RefreshProblem` in the app), as the agent is told them. */
export type AgentProblem =
  | "offline"
  | "vpn-required"
  | "ilias-changed"
  | "alma-changed"
  | "login-rejected"
  | "login-paused"
  | "login-interactive"
  | "rate-limited"
  | "server"
  | "storage-full";

export type AgentLogin = "none" | "checking" | "verified" | "rejected" | "paused" | "interactive";

export interface AgentStatus {
  /** The last refresh that finished (ms), null before the first. */
  lastRefreshAt: number | null;
  problem: AgentProblem | null;
  uniLogin: AgentLogin;
}

export interface AgentProfile {
  programme: { id: string; name: string };
  /** Null until the student entered a study start, and outside the study time. */
  studySemester: number | null;
  /** The chosen track's name, null while undecided. */
  track: string | null;
}

/** A catalog module of the student's programme with the student's state; `inPlan` marks the ones the student's track takes. */
export interface AgentModule {
  code: ModuleCode;
  name: string;
  ects: number;
  status: ModuleStatus;
  inPlan: boolean;
  /** A German grade only (1,0 best); a grade in juristischen Punkten is `points`, so a reader that knows no scale never sees one. */
  grade?: number;
  /** A grade in juristischen Punkten (0–18, higher is better, passed from 4), for a module of a part graded so; absent from older apps. */
  points?: number;
  attempt?: number;
  semester?: string;
  /** The block or area it counts in, by name. */
  countsIn?: string;
}

/**
 * What the cohort's chat says differs for a lesson and no official source confirms (`Session.unofficial`): cancelled, or another
 * time or room, each only where it differs. The lesson's own fields stay the official ones.
 */
export interface AgentUnofficial {
  status: "cancelled" | "changed";
  start?: number;
  end?: number;
  room?: string;
}

export interface AgentLesson {
  date: IsoDate;
  start: number;
  end: number;
  module?: ModuleCode;
  title: string;
  kind: CourseKind;
  group?: string;
  room?: string;
  online: boolean;
  status: "normal" | "changed" | "cancelled" | "extra";
  usual?: { room?: string; start: number; end: number };
  cancelledBy?: "break" | "source";
  unofficial?: AgentUnofficial;
  source: SessionSource;
  link?: string;
}

export interface AgentSlot {
  start: number;
  end: number;
  room?: string;
  cancelled: boolean;
}

/** An open change of the student's timetable, from today on. */
export interface AgentChange {
  kind: SessionChangeKind;
  date: IsoDate;
  module?: ModuleCode;
  title: string;
  courseKind: CourseKind;
  before?: AgentSlot;
  after: AgentSlot;
}

export type AgentDateKind = "deadline" | "exam" | "registration" | "event";

export interface AgentDate {
  id: string;
  kind: AgentDateKind;
  title: string;
  date: IsoDate;
  endDate?: IsoDate;
  start?: number;
  end?: number;
  place?: string;
  module?: ModuleCode;
  /** An exam the student is registered for in Alma is `own`, with Alma's link (`agentDate`). */
  source: Exclude<EventSource, "alma">;
  estimated: boolean;
  /** The cohort's word, which no official source confirms (always `estimated` too). */
  unofficial?: true;
  /** An ILIAS peer-feedback deadline: its title is the assignment's, as the submission's is (`isPeerFeedback`). */
  peerFeedback?: true;
  done: boolean;
  registration?: {
    opens?: IsoDate;
    opensAt?: number;
    closes?: IsoDate;
    closesAt?: number;
    phase: "upcoming" | "open" | "closed";
    registered: boolean;
  };
  exam?: { sitting: "main" | "resit"; interimTest: boolean };
  /** At most `AGENT_INFO_CHARS` characters, per subject for a window several share (`StudyEvent.sharedBy`). */
  info?: string;
  link?: string;
}

export type AgentOutlook = "none" | "needs" | "safe" | "unreachable" | "reached" | "missed";

export interface AgentOrientationPart {
  name: string;
  met: boolean;
  ects: number;
  required: number;
  deadline: IsoDate;
  kind: OrientationKind;
}

export interface AgentProgress {
  ects: {
    earned: number;
    total: number;
    blocks: readonly { name: string; earned: number; min: number; max: number }[];
  };
  /**
   * Every value here is a German grade; one in juristischen Punkten goes to a `points` field (docs/connector.md), which
   * older apps leave out and older servers don't read, so neither shows Punkte as a German grade.
   */
  grade: {
    current: number | null;
    /** `points`: the mean of a group graded in Punkten, where `mean` is null. Empty on `mixedScales` so no cross-scale weight leaks. */
    groups: readonly { weight: number; ects: number; mean: number | null; points?: number }[];
    target?: number;
    /** What the grades still to come need for the target (`targetOutlook`). */
    outlook: AgentOutlook;
    needs?: number;
    /**
     * The degree's parts the app has no catalog for yet (`Composition.missing`), once each: `current`, `outlook` and `needs` are
     * the other parts' alone. Absent when none, and from older apps.
     */
    partsMissing?: readonly PartRole[];
    /** A catalog on Punkte alone: its Gesamtnote, Zielnote and outlook in Punkten (`current` null, outlook `none` above). */
    points?: { current: number | null; target?: number; outlook: AgentOutlook; needs?: number };
    /** A degree whose parts grade on different scales: it has no Gesamtnote (`OverallGrade.mixedScales`). */
    mixedScales?: true;
    /** The ordinance leaves open how `current` is formed, so the certificate's may differ (`OverallGrade.unconfirmed`). */
    unconfirmed?: true;
    /**
     * A composed degree's parts: each part's Fachnote on its own scale, a German grade as `grade`, one in Punkten as `points`.
     * `weight` is its share of the Gesamtnote; absent with `mixedScales` (without a Gesamtnote there is nothing to weigh them in,
     * and a weight invites an average) and from older apps.
     */
    parts?: readonly { name: string; grade?: number; points?: number; weight?: number; ects: number }[];
  };
  /**
   * `kind`: an Orientierungsprüfung, or deadlines a Besonderer Teil sets for single modules (`OrientationKind`); absent from older apps.
   * `parts`: in a composed degree where more than one part has its own rule, each part's status, kind and deadline.
   */
  orientation: {
    met: boolean;
    ects: number;
    required: number;
    deadline: IsoDate;
    kind?: OrientationKind;
    parts?: readonly AgentOrientationPart[];
  } | null;
  areas:
    | readonly { name: string; ects: number; min: number; max: number; state: "empty" | "ok" | "outOfRange" }[]
    | null;
  /** `kind`: the study's step (`MilestoneKind`); a part's Fristmodule are "moduleDeadlines", not "orientation". `part`: the part's name in a composed degree. */
  milestones: readonly {
    kind: string;
    part?: string;
    date: IsoDate;
    done: boolean | null;
    past: boolean;
    estimated: boolean;
  }[];
}

export interface AgentTodo {
  text: string;
  module?: ModuleCode;
  due?: IsoDate;
  done: boolean;
}

/** A share the student can choose (`PlanSettings.sharePercent`): everything understood after this many percent of the time. */
export type AgentShare = 60 | 70 | 80;

/**
 * The plan's share setting: the student's choice (null: from the target grade, else 70) and the share in effect (`chooseShare`),
 * which is the choice when there is one.
 */
export interface AgentPlanSettings {
  share: AgentShare | null;
  used: AgentShare;
}

/**
 * A sub-chapter row. Its `id` is its chapter key without `<module>:<semester>:` (`3/3.2`, `k7f3/p2x9`), so it names the row to
 * `update_study_plan`. `understood` is its own tick, absent when not ticked; a sub-chapter of a chapter ticked as a whole keeps
 * its own value.
 */
export interface AgentPlanPart {
  id: string;
  /** The number the student sees, only where it isn't the id's last part (own lists: `ownChapterList`). */
  number?: string;
  /** At most `AGENT_PLAN_TITLE_CHARS`. */
  title: string;
  understood?: true;
}

/** A chapter row; `id` as for sub-chapters (`3`, `k7f3`). */
export interface AgentPlanChapter {
  id: string;
  number?: string;
  title: string;
  understood?: true;
  /** Absent for a chapter without sub-chapters, and for one whose sub-chapters were left out (`partsLeftOut`). */
  parts?: readonly AgentPlanPart[];
  /** The module's rows passed their cap: this many sub-chapters of this chapter are left out (only the last chapters lose them). */
  partsLeftOut?: number;
}

export type AgentPlanStatus =
  | "ahead"
  | "on_track"
  | "behind"
  | "waiting"
  | "pre_learn"
  | "preparation"
  | "done"
  | "exam_past";

/**
 * A module of the plan. The fields from `semester` on came with the assistant's plan writes (consent 3): they are there together
 * or not at all, so an app before them, or a link whose student hasn't agreed to them, sends none.
 */
export interface AgentPlanModule {
  code: ModuleCode;
  /** The chapter list's chapters, all of them, whether `chapterList` carries them or not. */
  chapters: number;
  understood: number;
  thisWeek: number;
  status: AgentPlanStatus;
  next: readonly string[];
  /** The semester of the chapter list; with module and id it makes the chapter key. */
  semester?: SemesterName;
  /** "Alles verstanden" by this day. */
  target?: IsoDate;
  exam?: IsoDate;
  examEstimated?: boolean;
  /** The share of the module's weight understood, 0–1, as the chart weights it. */
  progress?: number;
  /** Where the plan says the module should stand today, 0–1 (the chart lane's `expected`). */
  expected?: number;
  /**
   * Every chapter of the list, in its order (so `chapters` long), each with its sub-chapters unless `partsLeftOut`. Exactly one
   * of `chapterList` and `chaptersLeftOut` comes with `semester`.
   */
  chapterList?: readonly AgentPlanChapter[];
  /** The snapshot's rows ran out (`AGENT_PLAN_ROWS`) before this module: no chapter rows. */
  chaptersLeftOut?: true;
}

/** A module of this semester with an exam ahead and no chapter list, which `add_chapter_list` can give one. */
export interface AgentPlanGap {
  code: ModuleCode;
  semester: SemesterName;
  exam: IsoDate;
}

/** "Heute" and the plan per module, from the app's study plan. */
export interface AgentPlan {
  today: {
    date: IsoDate;
    minutes: number;
    picks: readonly { kind: "chapter" | "todo"; module?: ModuleCode; title: string; pages?: string; minutes: number }[];
  };
  modules: readonly AgentPlanModule[];
  /** Comes exactly when the modules carry their plan fields (consent 3), which all of them do then. */
  settings?: AgentPlanSettings;
  /**
   * The modules the plan has no chapters for; empty when none lacks them. There exactly when the app takes a chapter list an
   * assistant made (consent 9), so its absence tells the server not to queue one.
   */
  without?: readonly AgentPlanGap[];
}

/** Ratings of some learning days: all of them, and those that weren't Again. */
export interface AgentRatings {
  total: number;
  correct: number;
}

/**
 * A deck's numbers as its statistics show them (`collectionStats` for that deck): counts only, never a card's text. Learning
 * days start at the options' hour (4:00 Berlin time by default), as on the screens.
 */
export interface AgentDeckStats {
  /** The deck's cards by state (mature: learnt, FSRS stability of 21 days or more); a paused deck's cards all count as paused. */
  cards: { new: number; learning: number; young: number; mature: number; suspended: number; paused: number };
  /** Ratings of the last 7 and the last 30 learning days, today's included. */
  ratings: { days7: AgentRatings; days30: AgentRatings };
  /** Ratings of review cards in the last 30 learning days: the recall rate the statistics show ("behalten"). */
  recall: AgentRatings;
  /** Cards marked as leeches, suspended ones left out. */
  leeches: number;
  /** The last learning day with a rating within the 26 weeks the statistics cover; absent without one. */
  lastDay?: IsoDate;
}

export interface AgentDeck {
  /** The deck's id (`isAgentDeckId`), which `delete_flashcards` takes. Absent from an app before deck deletion. */
  id?: string;
  name: string;
  module?: ModuleCode;
  /** Cards for today as the deck's row counts them: new, due and learning steps, limits applied; 0 while paused. */
  due: number;
  /** Paused by the student, so out of today's plan. An app before deck statistics left paused decks out. */
  paused?: true;
  /** Absent from an app before deck statistics. */
  stats?: AgentDeckStats;
}

export interface AgentCards {
  due: { new: number; review: number; learning: number };
  /** Every deck in the student's order. */
  decks: readonly AgentDeck[];
  /** Learning days in a row with ratings (`CollectionStats.streak`). With `forecast` or not at all: absent before consent 8. */
  streak?: number;
  /** Cards due on each of the next `AGENT_FORECAST_DAYS` learning days, today with the overdue ones first; paused decks left out. */
  forecast?: readonly number[];
}

/** New and changed ILIAS items, titles only. */
export interface AgentDocuments {
  files: readonly {
    title: string;
    module?: ModuleCode;
    folder: string;
    kind: "new" | "new_version";
    changedPages?: readonly (readonly [number, number])[];
    date: IsoDate;
    link?: string;
  }[];
  items: readonly { kind: string; title: string; module?: ModuleCode; date: IsoDate; link?: string }[];
  coursePages: readonly { course: string; module?: ModuleCode; excerpt: string; date: IsoDate; link?: string }[];
}

/** The parts the app shapes from its own state (study plan, flashcards, documents). */
export type AgentAppPart = "plan" | "cards" | "documents";

export interface AgentSnapshot {
  v: typeof AGENT_SNAPSHOT_VERSION;
  /** When the app built it (ms). */
  builtAt: number;
  /** The Berlin day of `builtAt`. */
  today: IsoDate;
  profile: AgentProfile;
  status: AgentStatus;
  modules: readonly AgentModule[];
  /** Those of `known.lessons`, cancelled ones included. */
  lessons: readonly AgentLesson[];
  changes: readonly AgentChange[];
  /** Those of `known.dates`. */
  dates: readonly AgentDate[];
  progress: AgentProgress;
  todos: readonly AgentTodo[];
  /** Null where the app has no plan (no module with a chapter list). */
  plan: AgentPlan | null;
  cards: AgentCards | null;
  /** Null without a uni login. */
  documents: AgentDocuments | null;
  /**
   * App parts its builder could not make, null above: that says nothing about the student. The demo snapshot, built off the
   * device, has none of them; the app always builds all three.
   */
  omitted?: readonly AgentAppPart[];
  /** The days its lessons and dates cover, first and last counted in. Absent from older apps, which cover `AGENT_REACH.narrow`. */
  known?: { lessons: AgentDays; dates: AgentDays };
}

export interface AgentDays {
  from: IsoDate;
  to: IsoDate;
}

/** Days a snapshot spans around the one it was built on. */
export interface AgentSpan {
  before: number;
  after: number;
}
/**
 * How far a snapshot's lessons and dates reach. Wide: the lessons of the next nine weeks, the dates past the end of the next
 * semester's exams. Narrow: what every app before `AgentSnapshot.known` sent, and the one that takes over where the wide one
 * wouldn't fit the server's 64 KB (`fitSnapshot`).
 */
export const AGENT_REACH = {
  wide: { lessons: { before: 14, after: 62 }, dates: { before: 30, after: 200 } },
  narrow: { lessons: { before: 7, after: 27 }, dates: { before: 14, after: 120 } },
} as const satisfies Record<string, { lessons: AgentSpan; dates: AgentSpan }>;
export type AgentReach = keyof typeof AGENT_REACH;
/** The days of the cards' forecast (`AgentCards.forecast`). */
export const AGENT_FORECAST_DAYS = 14;
/** Central dates carry long texts; agents get the start. */
export const AGENT_INFO_CHARS = 300;
export const AGENT_EXCERPT_CHARS = 500;
/** Done to-dos stay while their due date is at most this many days back. */
export const DONE_TODO_DAYS = 7;
/** Chapter rows (chapters and sub-chapters) of one module at most: the last chapters lose their sub-chapters past it. */
export const AGENT_PLAN_MODULE_ROWS = 200;
/**
 * The chapter rows' size ladder. A snapshot carries at most `AGENT_PLAN_ROWS` rows (the reader's cap; modules past the budget
 * carry chapters only, then none, `chaptersLeftOut`), but how many fit the server's 64 KB depends on how well the rest of the
 * snapshot and the titles gzip, which only sealing tells. So the app climbs down the rungs of `AGENT_LADDER` (800, 400, 200 rows,
 * then with the narrow reach 200, 100, 50, 0; `fitSnapshot`): it builds with each rung's budget and seals, and takes the first
 * rung that seals to at most `AGENT_PLAN_SEALED_BYTES`. The last rung, 0, is taken whatever it seals to. No rung but that last is promised to fit:
 * the measurements in the connector's `snapshotSize.test.ts` say which rung a student with a few decks and the central lists
 * gets (800) and which the worst cases get.
 * At 0 no module carries chapter rows: one with chapters says `chaptersLeftOut`, one whose list has no chapters carries an
 * empty `chapterList`; the plan keeps the share setting and every module's other plan fields (semester, target, exam,
 * progress and the rest). So it seals to what the same snapshot sealed to before the rows came plus those fields: not less,
 * and on a snapshot whose decks alone pass 64 KB it fails as that one did.
 */
export const AGENT_PLAN_ROWS = 800;
/** A sealed snapshot past this climbs down a rung: 2 KB under 60 KB, which leaves the server's 64 KB some room. */
export const AGENT_PLAN_SEALED_BYTES = 59_000;
/** A chapter row's title is cut to this many characters (`truncate`, with "…"). */
export const AGENT_PLAN_TITLE_CHARS = 60;
/** A chapter row's shown number at most: an own list's typed one (12) with a sub-chapter's place (".40"). */
export const AGENT_PLAN_NUMBER_CHARS = 16;
