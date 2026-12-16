/**
 * Builds the `AppSnapshot` from the runtime. Every part is memoised on the identity of what it reads, so `getSnapshot()` returns
 * the same object until something changed, and a change rebuilds only its parts (a rating doesn't recompute study plans).
 */
import {
  berlinToday,
  collectionStats,
  DEFAULT_FOLLOWED_GROUPS,
  DEFAULT_LEARNING_OPTIONS,
  followedGroups,
  inCentralDepartment,
  type Clock,
  type ExamPeriod,
  type EventTopic,
  type ModuleLiterature,
  type ProgrammeCatalog,
  type SemesterCalendar,
  type SourceGroup,
  type StudyData,
} from "@studium-autopilot/core";
import { DEFAULT_CANTEEN, type CanteenId, type LoginState } from "@studium-autopilot/uni";
import type { ChangeNotifications, CentralStatus, DocumentStorage, MensaValues, ProgrammeRequest, SyncValues } from "../data/deviceRepo";
import { EMPTY_TIMETABLE } from "../data/referenceRepo";
import { EMPTY_PROFILE } from "../data/userRepo";
import type { ConnectionsSnapshot } from "../state/connections";
import type { ConnectorSnapshot } from "../state/connector";
import type { LearningSnapshot } from "../state/learning";
import type { RelayStatus } from "../state/relay";
import type { AppSnapshot, DeviceSettings, InterestsSnapshot, MensaSnapshot, ModulePart, SyncStatus } from "../state/store";
import { openTimetableChanges } from "./changes";
import { EMPTY_DOCUMENTS } from "./documents";
import { createLearningView } from "./learningView";
import { memo } from "./memo";
import { mirrorView, NO_MIRROR_VIEW } from "./mirror/view";
import { buildPlans, EMPTY_PLAN, type PlanSnapshot } from "./planView";
import { canLink, CONNECTOR_ORIGIN } from "./connector/deps";
import { connectorView, NO_LINK } from "./connector/view";
import type { LoginStatus, RefreshStatus, Runtime } from "./runtime";
import { createStudyView } from "./studyView";

const pausedUntilOf = (state: LoginState): number => Math.max(0, ...Object.values(state.services).map((s) => s.pausedUntil ?? 0));

/** `paused`: the pause runs now, passed in so the memo of the connections ends with it. */
function uniLoginOf(login: LoginStatus, state: LoginState, paused: boolean): ConnectionsSnapshot["uniLogin"] {
  const userName = login.userName;
  const pausedUntil = pausedUntilOf(state);
  const stored = userName !== null && login.stored;
  const interactive = Object.values(state.services).find((s) => s.interactive !== null)?.interactive ?? null;
  const of = (value: ConnectionsSnapshot["uniLogin"]["state"]) => ({
    state: value,
    stored,
    userName,
    pausedUntil: value === "paused" ? pausedUntil : null,
    interactive: value === "interactive" ? interactive : null,
  });
  if (login.checking) return of("checking");
  if (!stored) return { state: "none", stored, userName: null, pausedUntil: null, interactive: null };
  if (state.rejectedAt !== null) return of("rejected");
  if (interactive !== null) return of("interactive");
  if (paused) return of("paused");
  // Credentials are stored only after ILIAS accepted them.
  return of("verified");
}

/** Another department's student: no Prüfungsphasen (one list, so the calendar's memo holds). */
const NO_EXAM_PERIODS: readonly ExamPeriod[] = [];

const EMPTY_LEARNING: LearningSnapshot = {
  decks: [],
  due: { new: 0, review: 0, learning: 0, heldBack: 0 },
  notes: () => [],
  noteCards: () => [],
  stats: () => collectionStats([], new Map(), [], 0, DEFAULT_LEARNING_OPTIONS.dayStartHour),
  check: () => ({ learnt: 0, open: 0, shaky: 0 }),
  options: DEFAULT_LEARNING_OPTIONS,
};

export interface SnapshotBuilder {
  snapshot(rt: Runtime | null): AppSnapshot;
  study(rt: Runtime): StudyData;
}

export function createSnapshotBuilder(clock: Clock, catalog: ProgrammeCatalog, published: SemesterCalendar): SnapshotBuilder {
  const studyView = createStudyView();
  const learningView = createLearningView(clock);
  const planView = memo(buildPlans);

  const notReady: AppSnapshot = {
    ready: false,
    failed: null,
    onboarded: false,
    demo: false,
    clock,
    study: { catalog, calendar: published, profile: EMPTY_PROFILE, modules: [], events: [], eventStates: [], courses: [] },
    timetable: EMPTY_TIMETABLE,
    timetableChanges: [],
    courseGroups: [],
    enrollments: null,
    todos: [],
    documents: EMPTY_DOCUMENTS,
    learning: EMPTY_LEARNING,
    plan: EMPTY_PLAN,
    connections: {
      uniLogin: { state: "none", stored: false, userName: null, pausedUntil: null, interactive: null },
      refresh: { running: false, step: null, progress: null, connected: false, downloaded: 0, runs: 0, counted: false, watched: false, outcome: null, lastSuccessAt: null, problem: null, closed: null },
      central: { state: "stale", checkedAt: null, notice: null },
      notifications: "on",
      refreshRuns: [],
    },
    settings: {
      appearance: "system",
      colourSet: "obsidian",
      documentStorage: { chosen: null, active: "device", moving: false, problem: null },
      changeNotifications: { timetable: true, ilias: true, documents: true },
      menuModulesOpen: false,
      modulePart: "files",
      programmeRequest: null,
      sync: { supported: false, on: false, running: false, lastSyncAt: null, problem: null },
      relay: { supported: false, on: false, running: false, lastSyncAt: null, problem: null, devices: null, open: null, canCreate: false },
    },
    interests: { groups: [], followedGroups: new Set(DEFAULT_FOLLOWED_GROUPS), hiddenTopics: new Set(), inDepartment: true },
    literature: [],
    mensa: { canteen: DEFAULT_CANTEEN, plans: {}, loading: new Set() },
    connector: NO_LINK,
    mirror: NO_MIRROR_VIEW,
    assistantChanges: [],
    deckArrivals: [],
  };

  const followed = memo((follows: ReadonlyMap<string, boolean>, inDepartment: boolean) => followedGroups(follows, inDepartment));
  const interests = memo(
    (groups: readonly SourceGroup[], following: ReadonlySet<string>, hiddenTopics: ReadonlySet<EventTopic>, inDepartment: boolean): InterestsSnapshot => ({
      groups,
      followedGroups: following,
      hiddenTopics,
      inDepartment,
    }),
  );
  const interestsOf = (rt: Runtime) => {
    const inDepartment = inCentralDepartment(rt.catalog);
    return interests(rt.reference.sourceGroups, followed(rt.user.follows, inDepartment), rt.user.hiddenTopics, inDepartment);
  };

  const study = (rt: Runtime): StudyData =>
    studyView.study({
      catalog: rt.catalog,
      // The Prüfungsphasen are the Fachbereich's: another department's student gets none rather than WiWi's.
      calendar: studyView.calendar(rt.published, inCentralDepartment(rt.catalog) ? rt.reference.examPeriods : NO_EXAM_PERIODS),
      profile: rt.user.profile,
      modules: rt.user.modules,
      central: rt.reference.events.central,
      offers: rt.reference.events.offers,
      interests: interestsOf(rt),
      ilias: rt.reference.events.ilias,
      own: rt.user.ownEvents,
      eventStates: rt.user.eventStates,
      courses: rt.user.courses,
      memberships: rt.iliasMemberships,
      timetables: rt.reference.timetables,
      hiddenSeries: rt.user.hiddenSeries,
      iliasGroups: rt.iliasGroups,
      groupChoices: rt.user.groupChoices,
      today: berlinToday(clock),
    });

  const connections = memo(
    (
      login: LoginStatus,
      loginState: LoginState,
      refresh: RefreshStatus,
      central: CentralStatus,
      notifications: ConnectionsSnapshot["notifications"],
      refreshRuns: ConnectionsSnapshot["refreshRuns"],
      paused: boolean,
    ): ConnectionsSnapshot => ({
      uniLogin: uniLoginOf(login, loginState, paused),
      refresh,
      central: { state: central.state, checkedAt: central.checkedAt, notice: central.notice },
      notifications,
      refreshRuns,
    }),
  );
  const status = (values: SyncValues, supported: boolean, running: boolean): SyncStatus => ({
    supported,
    on: values.on,
    running,
    lastSyncAt: values.lastSyncAt,
    problem: values.problem,
  });
  const syncStatus = memo(status);
  const relayStatus = memo(
    (values: SyncValues, supported: boolean, running: boolean, canCreate: boolean): RelayStatus => ({ ...status(values, supported, running), devices: values.devices, open: values.open ?? null, canCreate }),
  );
  const settings = memo(
    (
      appearance: DeviceSettings["appearance"],
      colourSet: DeviceSettings["colourSet"],
      storage: DocumentStorage,
      changes: ChangeNotifications,
      menuModulesOpen: boolean,
      modulePart: ModulePart,
      programmeRequest: ProgrammeRequest | null,
      sync: SyncStatus,
      relay: RelayStatus,
    ): DeviceSettings => ({
      appearance,
      colourSet,
      documentStorage: { chosen: storage.chosen, active: storage.active, moving: storage.moving, problem: storage.problem },
      changeNotifications: changes,
      menuModulesOpen,
      modulePart,
      programmeRequest: programmeRequest ? { programme: programmeRequest.programme, sent: programmeRequest.sentAt !== null } : null,
      sync,
      relay,
    }),
  );
  const timetableChanges = memo(openTimetableChanges);
  const mensa = memo((values: MensaValues, loading: ReadonlySet<CanteenId>): MensaSnapshot => ({ canteen: values.canteen, plans: values.plans, loading }));
  const connector = memo(connectorView);
  const mirror = memo(mirrorView);
  const assemble = memo(
    (
      onboarded: boolean,
      demo: boolean,
      studyData: StudyData,
      timetable: AppSnapshot["timetable"],
      changes: AppSnapshot["timetableChanges"],
      courseGroups: AppSnapshot["courseGroups"],
      enrollments: AppSnapshot["enrollments"],
      todos: AppSnapshot["todos"],
      documents: AppSnapshot["documents"],
      learning: LearningSnapshot,
      plan: PlanSnapshot,
      connected: ConnectionsSnapshot,
      device: DeviceSettings,
      interested: InterestsSnapshot,
      literature: readonly ModuleLiterature[],
      canteens: MensaSnapshot,
      linked: ConnectorSnapshot,
      assistantChanges: AppSnapshot["assistantChanges"],
      deckArrivals: AppSnapshot["deckArrivals"],
      mirrored: AppSnapshot["mirror"],
    ): AppSnapshot => ({
      ready: true, failed: null, onboarded, demo, clock, study: studyData, timetable, timetableChanges: changes, courseGroups, enrollments, todos, documents, learning, plan, connections: connected, settings: device,
      interests: interested,
      literature,
      mensa: canteens,
      connector: linked,
      mirror: mirrored,
      assistantChanges,
      deckArrivals,
    }),
  );

  return {
    study,
    snapshot(rt) {
      if (!rt) return notReady;
      const today = berlinToday(clock);
      const studyData = study(rt);
      const { timetable, courses } = studyView.timetable(studyData, rt.reference.timetables.central, rt.reference.timetables.alma, rt.user.hiddenSeries, today, rt.iliasGroups, rt.user.groupChoices);
      const plan = planView(studyData, timetable, rt.reference.chapterLists, rt.user.ownLists, rt.user.ticks, rt.user.todos, rt.user.planSettings, rt.user.planDay, today);
      const learning = learningView.snapshot({
        decks: rt.learning.decks,
        notes: rt.learning.notes,
        states: rt.learning.states,
        reviews: rt.learning.reviews,
        extraNew: rt.learning.extraNew,
        options: rt.learning.options,
      });
      return assemble(
        rt.user.onboarded,
        rt.device.demo,
        studyData,
        timetable,
        timetableChanges(rt.device.sessionChanges, timetable, today),
        courses,
        rt.device.enrollments,
        rt.user.todos,
        rt.documents,
        learning,
        plan,
        connections(rt.login, rt.device.loginState, rt.refresh, rt.device.central, rt.notifications, rt.device.refreshRuns, pausedUntilOf(rt.device.loginState) > clock.now()),
        settings(
          rt.device.appearance,
          rt.device.colourSet,
          rt.device.documentStorage,
          rt.device.changeNotifications,
          rt.device.menuModulesOpen,
          rt.device.modulePart,
          rt.device.programmeRequest,
          syncStatus(rt.device.sync, rt.deps.sync !== undefined, rt.syncRunning.sync),
          relayStatus(rt.device.relay, rt.deps.relay !== undefined && rt.deps.relaySetup !== undefined, rt.syncRunning.relay, rt.deps.relaySetup?.canCreate() ?? false),
        ),
        interestsOf(rt),
        rt.reference.literature,
        mensa(rt.device.mensa, rt.mensaLoading),
        connector(
          rt.device.connector,
          rt.connectorLinked,
          rt.deps.connector ? canLink(rt.deps.connector) : false,
          rt.deps.connector?.origin ?? CONNECTOR_ORIGIN,
          rt.sentDecks,
          rt.device.assistantReminder,
          rt.device.demo,
          rt.deps.demoScenarios?.reminder === true,
        ),
        rt.device.assistantChanges,
        rt.device.deckArrivals,
        mirror(rt.device.mirror, rt.deps.mirror !== undefined, rt.mirrorPushing !== null, rt.device.demo && !rt.deps.mirror?.standIn),
      );
    },
  };
}
