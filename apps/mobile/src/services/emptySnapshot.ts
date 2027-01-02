/** The initial not-ready `AppSnapshot` served while the database opens and migrates (`services/snapshot.ts`). */
import {
  collectionStats,
  DEFAULT_LEARNING_OPTIONS,
  departmentsOf,
  followedGroups,
  inCentralDepartment,
  type Clock,
  type ProgrammeCatalog,
  type SemesterCalendar,
} from "@studium-autopilot/core";
import { MENSA_DEFAULTS } from "../data/mensaValues";
import { EMPTY_TIMETABLE } from "../data/referenceRepo";
import { EMPTY_PROFILE } from "../data/userRepo";
import type { LearningSnapshot } from "../state/learning";
import type { AppSnapshot } from "../state/store";
import { NEVER_READ } from "./feedsRead";
import { NO_LINK } from "./connector/view";
import { EMPTY_DOCUMENTS } from "./documents";
import { NO_MIRROR_VIEW } from "./mirror/view";
import { EMPTY_PLAN } from "./planView";

const EMPTY_LEARNING: LearningSnapshot = {
  decks: [],
  due: { new: 0, review: 0, learning: 0, heldBack: 0 },
  notes: () => [],
  noteCards: () => [],
  nextDay: () => null,
  laterToday: 0,
  memory: { answers: 0, pace: "usual", weights: DEFAULT_LEARNING_OPTIONS.weights },
  stats: () => collectionStats([], new Map(), [], 0, DEFAULT_LEARNING_OPTIONS.dayStartHour),
  check: () => ({ learnt: 0, open: 0, shaky: 0 }),
  options: DEFAULT_LEARNING_OPTIONS,
};

export function emptySnapshot(clock: Clock, catalog: ProgrammeCatalog, published: SemesterCalendar): AppSnapshot {
  const departments = departmentsOf(catalog);
  return {
    ready: false,
    failed: null,
    onboarded: false,
    demo: false,
    clock,
    study: {
      catalog,
      calendar: published,
      profile: EMPTY_PROFILE,
      modules: [],
      events: [],
      eventStates: [],
      courses: [],
    },
    timetable: EMPTY_TIMETABLE,
    published: EMPTY_TIMETABLE,
    timetableChanges: [],
    courseGroups: [],
    enrollments: null,
    todos: [],
    documents: EMPTY_DOCUMENTS,
    learning: EMPTY_LEARNING,
    plan: EMPTY_PLAN,
    connections: {
      uniLogin: { state: "none", stored: false, userName: null, pausedUntil: null, interactive: null },
      refresh: {
        running: false,
        step: null,
        progress: null,
        connected: false,
        downloaded: 0,
        runs: 0,
        counted: false,
        watched: false,
        silent: false,
        reading: false,
        outcome: null,
        lastSuccessAt: null,
        feedsReadAt: NEVER_READ,
        documentsReadAt: null,
        problem: null,
        closed: null,
      },
      central: { state: "stale", checkedAt: null, notice: null },
      notifications: "unknown",
      refreshRuns: [],
    },
    settings: {
      appearance: "system",
      colourSet: "obsidian",
      documentStorage: { chosen: null, active: "device", moving: false, problem: null },
      changeNotifications: { timetable: true, ilias: true, documents: true },
      menuModulesOpen: false,
      datesView: "required",
      datesScale: "week",
      loginCardPutAway: false,
      programmeRequest: null,
      sync: { supported: false, on: false, running: false, lastSyncAt: null, problem: null },
      relay: {
        supported: false,
        on: false,
        running: false,
        lastSyncAt: null,
        problem: null,
        devices: null,
        open: null,
        canCreate: false,
      },
    },
    interests: {
      groups: [],
      followedGroups: followedGroups(new Map(), departments),
      hiddenTopics: new Set(),
      inDepartment: inCentralDepartment(catalog),
      departments,
      groupDepartments: new Map(),
      hasDepartmentGroups: false,
    },
    literature: [],
    mensa: { ...MENSA_DEFAULTS, loading: new Set() },
    mail: { unread: { kind: "unknown" } },
    connector: NO_LINK,
    mirror: NO_MIRROR_VIEW,
    assistantChanges: [],
    deckArrivals: [],
  };
}
