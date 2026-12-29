/**
 * The boundary between the data layer (`src/data`, `src/services`, `src/native`) and the screens (`app/`, `src/ui`,
 * `src/screens`). Screens read selected slices of one immutable snapshot (`useSnapshotSelector`) and call domain-grouped
 * actions (`useActions().study`, `.documents`, `.learning`, `.account`, `.mail`, `.mensa`, `.settings`, `.connector`,
 * `.mirror`, `.relay`); they compute view models themselves with `@studium-autopilot/core` and format them in German.
 */
import { createContext, useContext, useSyncExternalStore } from "react";
import type {
  Clock,
  CourseGroups,
  Interests,
  ModuleLiterature,
  SessionChange,
  SourceGroup,
  StudyData,
  Timetable,
  Todo,
} from "@studium-autopilot/core";
import type { PlanSnapshot } from "../services/planView";
import type { AssistantChange, AssistantChangeActions } from "./assistantChanges";
import type { AccountActions, ConnectionsSnapshot, EnrollmentCheck } from "./connections";
import type { ConnectorActions, ConnectorSnapshot } from "./connector";
import type { DeckArrival, DeckArrivalActions } from "./deckArrivals";
import type { DocumentActions, DocumentsSnapshot } from "./documents";
import type { LearningActions, LearningSnapshot } from "./learning";
import type { MailActions, MailSnapshot } from "./mail";
import type { MensaActions, MensaSnapshot } from "./mensa";
import type { MirrorActions, MirrorSnapshot } from "./mirror";
import type { RelayActions } from "./relay";
import { useSelectedSnapshot, type Equality } from "./selector";
import type { DeviceSettings, SettingsActions } from "./settings";
import type { StudyActions } from "./study";
import type { BoardActions, BoardView } from "./boards";

export type { MealCode, MensaActions, MensaPlanState, MensaPrefs, MensaSnapshot, StoredOpening } from "./mensa";
export type {
  DeviceSettings,
  DocumentStorageStatus,
  DatesView,
  SettingsActions,
  SyncProblem,
  SyncStatus,
} from "./settings";
export type { AnsweredTrack, OwnEventInput, StudyActions } from "./study";
export type { BoardActions, BoardView } from "./boards";
export type { AccountActions } from "./connections";
export type { DocumentActions } from "./documents";
export type { LearningActions } from "./learning";
export type { MailActions, MailSnapshot, UnreadMails } from "./mail";

export interface AppSnapshot {
  /** False while the database opens and migrates; screens show nothing (the splash stays). */
  ready: boolean;
  /** Set while not ready when the database can't be opened: "newer-data" after a rollback, "storage" otherwise. */
  failed: "newer-data" | "storage" | null;
  /** False until the first-start screen was completed. */
  onboarded: boolean;
  demo: boolean;
  clock: Clock;
  /** Everything the study rules read (catalog, profile, module states, events incl. own ones, event states, calendar). */
  study: StudyData;
  /** Merged timetable (Alma before central, of parallel groups only the student's) with the student's hidden series. */
  timetable: Timetable;
  /** What changed in that timetable since the student last opened Änderungen (`services/changes.ts`). */
  timetableChanges: readonly SessionChange[];
  /** The courses with parallel groups and the student's group in each, for the group picker on Heute's week. */
  courseGroups: readonly CourseGroups[];
  /** Alma's page "Belegungen", read once a day (`services/enrollments.ts`); null before the first read. */
  enrollments: EnrollmentCheck | null;
  todos: readonly Todo[];
  /** The pages the student's assistant made (`state/boards.ts`), the proposed ones too, by title. */
  boards: readonly BoardView[];
  documents: DocumentsSnapshot;
  learning: LearningSnapshot;
  /** The study plans of this semester's modules and "Heute" (`services/planView.ts`). */
  plan: PlanSnapshot;
  connections: ConnectionsSnapshot;
  settings: DeviceSettings;
  interests: InterestsSnapshot;
  /** The literature lists of the central data, for the module page (`literatureOf`). */
  literature: readonly ModuleLiterature[];
  mensa: MensaSnapshot;
  /** The Postfach's number of unread mails (`services/mail.ts`); its lists stay in the screens' memory. */
  mail: MailSnapshot;
  /** Einstellungen › KI-Assistenten (`services/connector/`). */
  connector: ConnectorSnapshot;
  /** Einstellungen › Unterlagen und Daten › Eigener Server (`services/mirror/`). */
  mirror: MirrorSnapshot;
  /** What linked assistants changed in the Lernplan, newest first (`state/assistantChanges.ts`). */
  assistantChanges: readonly AssistantChange[];
  /** Decks linked assistants sent that the app added on its own (`state/deckArrivals.ts`). */
  deckArrivals: readonly DeckArrival[];
}

/**
 * What the student follows among the central dates (the Quellen screen, onboarding, the Termine filter). `study.events` already
 * holds only the dates these let through; a `required` date always comes when it carries a module, is university-wide or belongs
 * to one of the student's departments, and otherwise only while they follow its group (core `isFollowed`).
 */
export interface InterestsSnapshot extends Interests {
  /** The groups of `quellen.json` and which of their channels the university sync reads. */
  groups: readonly SourceGroup[];
  /** Whether `groups` includes any group belonging to one of the student's departments. */
  hasDepartmentGroups: boolean;
}

/** Domain-grouped store actions exposed by `useActions()` and `AppStore.actions`. */
export interface AppActions {
  readonly study: StudyActions;
  readonly boards: BoardActions;
  readonly account: AccountActions;
  readonly documents: DocumentActions;
  readonly learning: LearningActions;
  readonly mail: MailActions;
  readonly mensa: MensaActions;
  readonly settings: SettingsActions;
  readonly connector: ConnectorActions & AssistantChangeActions & DeckArrivalActions;
  readonly mirror: MirrorActions;
  readonly relay: RelayActions;
}

/** One per app, implemented on SQLite by `createAppStore`. */
export interface AppStore {
  getSnapshot(): AppSnapshot;
  subscribe(listener: () => void): () => void;
  actions: AppActions;
}

const StoreContext = createContext<AppStore | null>(null);
export const StoreProvider = StoreContext.Provider;

function useStore(): AppStore {
  const store = useContext(StoreContext);
  if (store === null) throw new Error("StoreProvider missing");
  return store;
}

export { shallowEqual, type Equality } from "./selector";

export function useSnapshot(): AppSnapshot {
  const store = useStore();
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}

/**
 * Subscribes only to the selected slice of `AppSnapshot`. Pass `shallowEqual` when selecting multiple slices into an object or
 * tuple so updates to unrelated slices (e.g. download progress ticks) do not re-render the caller.
 */
export function useSnapshotSelector<T>(selector: (snapshot: AppSnapshot) => T, isEqual: Equality<T> = Object.is): T {
  return useSelectedSnapshot(useStore(), selector, isEqual);
}

export function useActions(): AppActions {
  return useStore().actions;
}

/** Reads the store's snapshot now, outside a render: what a callback needs between two renders (a pull's start and end). */
export function useSnapshotReader(): () => AppSnapshot {
  const store = useStore();
  return () => store.getSnapshot();
}
