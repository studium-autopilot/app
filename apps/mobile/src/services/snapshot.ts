/**
 * Builds the `AppSnapshot` from the runtime. Every part is memoised on the identity of what it reads, so `getSnapshot()` returns
 * the same object until something changed, and a change rebuilds only its parts (a rating doesn't recompute study plans).
 */
import {
  berlinToday,
  departmentsOf,
  examPeriodsFor,
  followedGroups,
  groupDepartmentsOf,
  hasDepartmentGroups,
  inCentralDepartment,
  type Clock,
  type EventTopic,
  type ModuleLiterature,
  type ProgrammeCatalog,
  type SemesterCalendar,
  type SourceGroup,
  type StudyData,
} from "@studium-autopilot/core";
import type { CanteenId } from "@studium-autopilot/uni";
import type { MensaValues } from "../data/mensaValues";
import type { ConnectionsSnapshot } from "../state/connections";
import type { ConnectorSnapshot } from "../state/connector";
import type { LearningSnapshot } from "../state/learning";
import type { MailSnapshot } from "../state/mail";
import type { AppSnapshot, DeviceSettings, InterestsSnapshot, MensaSnapshot } from "../state/store";
import { openTimetableChanges } from "./changes";
import { shownCanteen } from "./mensa";
import { emptySnapshot } from "./emptySnapshot";
import { createLearningView } from "./learningView";
import { memo } from "./memo";
import { mirrorView } from "./mirror/view";
import { mayUseNotion } from "./notion/sync";
import { notionView } from "./notion/view";
import { buildPlans, type PlanSnapshot } from "./planView";
import { canLink, CONNECTOR_ORIGIN } from "./connector/deps";
import { connectorView } from "./connector/view";
import type { Runtime } from "./runtime";
import {
  centralStatusOf,
  connectionsOf,
  deviceSettingsOf,
  pausedUntilOf,
  relayStatusOf,
  syncStatusOf,
  uniLoginOf,
} from "./snapshotSlices";
import { createStudyView } from "./studyView";

export interface SnapshotBuilder {
  snapshot(rt: Runtime | null): AppSnapshot;
  study(rt: Runtime): StudyData;
}

export function createSnapshotBuilder(
  clock: Clock,
  catalog: ProgrammeCatalog,
  published: SemesterCalendar,
): SnapshotBuilder {
  const studyView = createStudyView();
  const learningView = createLearningView(clock);
  const planView = memo(buildPlans);
  const notReady = emptySnapshot(clock, catalog, published);

  const departments = memo(departmentsOf);
  const examPeriods = memo(examPeriodsFor);
  const groupDepartments = memo(groupDepartmentsOf);
  const followed = memo(
    (follows: ReadonlyMap<string, boolean>, depts: ReadonlySet<string>, groups: readonly SourceGroup[]) =>
      followedGroups(follows, depts, groups),
  );
  const interests = memo(
    (
      groups: readonly SourceGroup[],
      following: ReadonlySet<string>,
      hiddenTopics: ReadonlySet<EventTopic>,
      inDepartment: boolean,
      depts: ReadonlySet<string>,
      groupDepts: ReadonlyMap<string, string | null>,
      hasOwnGroups: boolean,
    ): InterestsSnapshot => ({
      groups,
      followedGroups: following,
      hiddenTopics,
      inDepartment,
      departments: depts,
      groupDepartments: groupDepts,
      hasDepartmentGroups: hasOwnGroups,
    }),
  );
  const interestsOf = (rt: Runtime) => {
    const depts = departments(rt.catalog);
    const inDepartment = inCentralDepartment(rt.catalog);
    const groups = rt.reference.sourceGroups;
    return interests(
      groups,
      followed(rt.user.follows, depts, groups),
      rt.user.hiddenTopics,
      inDepartment,
      depts,
      groupDepartments(groups),
      hasDepartmentGroups(groups, depts),
    );
  };

  const study = (rt: Runtime): StudyData =>
    studyView.study({
      catalog: rt.catalog,
      // Only exam periods of the student's department(s) enter the calendar.
      calendar: studyView.calendar(rt.published, examPeriods(rt.reference.examPeriods, departments(rt.catalog))),
      profile: rt.user.profile,
      modules: rt.user.modules,
      central: rt.reference.events.central,
      offers: rt.reference.events.offers,
      interests: interestsOf(rt),
      ilias: rt.reference.events.ilias,
      own: rt.user.ownEvents,
      eventStates: rt.user.eventStates,
      courses: rt.user.courses,
      memberships: rt.docs.iliasMemberships,
      timetables: rt.reference.timetables,
      hiddenSeries: rt.user.hiddenSeries,
      iliasGroups: rt.docs.iliasGroups,
      groupChoices: rt.user.groupChoices,
      today: berlinToday(clock),
    });

  const uniLogin = memo(uniLoginOf);
  const central = memo(centralStatusOf);
  const connections = memo(connectionsOf);
  const syncStatus = memo(syncStatusOf);
  const relayStatus = memo(relayStatusOf);
  const settings = memo(deviceSettingsOf);
  const timetableChanges = memo(openTimetableChanges);
  const mensa = memo((values: MensaValues, canteen: CanteenId, loading: ReadonlySet<CanteenId>): MensaSnapshot => ({
    ...values,
    canteen,
    loading,
  }));
  const mail = memo((unread: number | null): MailSnapshot => ({
    unread: unread === null ? { kind: "unknown" } : { kind: "known", count: unread },
  }));
  const connector = memo(connectorView);
  const mirror = memo(mirrorView);
  const notion = memo(notionView);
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
      mailbox: MailSnapshot,
      linked: ConnectorSnapshot,
      assistantChanges: AppSnapshot["assistantChanges"],
      deckArrivals: AppSnapshot["deckArrivals"],
      mirrored: AppSnapshot["mirror"],
      inNotion: AppSnapshot["notion"],
    ): AppSnapshot => ({
      ready: true,
      failed: null,
      onboarded,
      demo,
      clock,
      study: studyData,
      timetable,
      timetableChanges: changes,
      courseGroups,
      enrollments,
      todos,
      documents,
      learning,
      plan,
      connections: connected,
      settings: device,
      interests: interested,
      literature,
      mensa: canteens,
      mail: mailbox,
      connector: linked,
      mirror: mirrored,
      notion: inNotion,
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
      const { timetable, courses } = studyView.timetable(
        studyData,
        rt.reference.timetables.central,
        rt.reference.timetables.alma,
        rt.user.hiddenSeries,
        today,
        rt.docs.iliasGroups,
        rt.user.groupChoices,
      );
      const plan = planView(
        studyData,
        timetable,
        rt.reference.chapterLists,
        rt.user.ownLists,
        rt.user.ticks,
        rt.user.todos,
        rt.user.planSettings,
        rt.user.planDay,
        today,
      );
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
        timetableChanges(rt.device.sessionChanges, timetable, today, rt.user.seenChanges),
        courses,
        rt.device.enrollments,
        rt.user.todos,
        rt.docs.snapshot,
        learning,
        plan,
        connections(
          uniLogin(rt.uni.login, rt.device.loginState, pausedUntilOf(rt.device.loginState) > clock.now()),
          rt.uni.refresh,
          central(rt.device.central),
          rt.notifications,
          rt.device.refreshRuns,
        ),
        settings(
          rt.device.appearance,
          rt.device.colourSet,
          rt.device.documentStorage,
          rt.device.changeNotifications,
          rt.device.menuModulesOpen,
          rt.device.datesView,
          rt.device.loginCardPutAway,
          rt.device.programmeRequest,
          syncStatus(rt.device.sync, rt.deps.sync !== undefined, rt.sync.running.sync),
          relayStatus(
            rt.device.relay,
            rt.deps.relay !== undefined && rt.deps.relaySetup !== undefined,
            rt.sync.running.relay,
            rt.deps.relaySetup?.canCreate() ?? false,
          ),
        ),
        interestsOf(rt),
        rt.reference.literature,
        mensa(rt.device.mensa, shownCanteen(rt), rt.mensa.loading),
        mail(rt.mail.unread),
        connector(
          rt.device.connector,
          rt.connector.linked,
          rt.deps.connector ? canLink(rt.deps.connector) : false,
          rt.deps.connector?.origin ?? CONNECTOR_ORIGIN,
          rt.connector.sentDecks,
          rt.device.assistantReminder,
          rt.device.demo,
          rt.deps.demoScenarios?.reminder === true,
          rt.docs.snapshot.modules.some((module) => module.fileCount > 0),
          rt.device.assistantSetup,
          rt.device.planHandoff,
        ),
        rt.device.assistantChanges,
        rt.device.deckArrivals,
        mirror(
          rt.device.mirror,
          rt.deps.mirror !== undefined,
          rt.mirror.pushing !== null,
          rt.device.demo && !rt.deps.mirror?.standIn,
        ),
        notion(
          rt.device.notion,
          rt.device.notionRows,
          rt.deps.notion !== undefined,
          rt.notion.running !== null,
          rt.notion.progress,
          !mayUseNotion(rt),
        ),
      );
    },
  };
}
