/**
 * The boundary between the data layer (`src/data`, `src/services`, `src/native`) and the screens (`app/`, `src/ui`,
 * `src/screens`). Screens read one immutable snapshot and call actions; they compute view models themselves with
 * `@studium-autopilot/core` (dashboardTiles, weekGrid, dueSoon, examOverview, studyProgress …) and format them in German.
 * The data layer never builds German text; the screens never touch SQLite, the network or the file system.
 *
 * The snapshot's larger parts and what their actions take and give are contracts of their own: `documents.ts`, `learning.ts`,
 * `connections.ts`.
 */
import { createContext, useContext, useSyncExternalStore } from "react";
import type {
  CardAction,
  Clock,
  CourseGroups,
  DeckId,
  EditableOptions,
  EventTopic,
  Interests,
  IsoDate,
  ListSuggestion,
  ModuleCode,
  ModuleLiterature,
  ModuleState,
  OwnCourse,
  OwnList,
  PlanSettings,
  ProgrammeFamily,
  ProgrammeId,
  SemesterName,
  SessionChange,
  SourceGroup,
  StudyData,
  StudyEvent,
  StudyProfile,
  SuggestionInput,
  SuggestionResult,
  Timetable,
  Todo,
  TodayPick,
  TrackId,
} from "@studium-autopilot/core";
import type { CanteenId, MealDay } from "@studium-autopilot/uni";
import type { MailAccess } from "../services/mail";
import type { ChapterListInput } from "../services/planActions";
import type { PlanSnapshot } from "../services/planView";
import type { ConnectionsSnapshot, EnrollmentCheck, LoginOutcome, RefreshOutcome } from "./connections";
import type { AssistantChange, AssistantChangeActions } from "./assistantChanges";
import type { DeckArrival, DeckArrivalActions } from "./deckArrivals";
import type { ConnectorActions, ConnectorSnapshot } from "./connector";
import type { MirrorActions, MirrorSnapshot } from "./mirror";
import type { RelayActions, RelayStatus } from "./relay";
import { useSelectedSnapshot, type Equality } from "./selector";
import type {
  AddedFiles,
  DocumentSearch,
  DocumentsSnapshot,
  DownloadOutcome,
  OwnFileRow,
  PickedUpload,
  PreparedFile,
} from "./documents";
import type {
  DeckPatch,
  ImportPreview,
  LearningScope,
  LearningSession,
  LearningSnapshot,
  NoteInput,
  ObsidianFile,
  ObsidianImportPreview,
} from "./learning";

// ---------------------------------------------------------------------------------------------------------------- snapshot

export interface AppSnapshot {
  /** False while the database opens and migrates; screens show nothing (the splash stays). */
  ready: boolean;
  /**
   * Set while not ready when the database can't be opened: "newer-data" after a rollback to an app older than the data (only an
   * update helps), "storage" for anything else (storage full, a damaged file).
   */
  failed: "newer-data" | "storage" | null;
  /** False until the first-start screen was completed. */
  onboarded: boolean;
  demo: boolean;
  clock: Clock;
  /** Everything the study rules read (catalog, profile, module states, events incl. own ones, event states, calendar). */
  study: StudyData;
  /** Merged timetable (Alma before central, of parallel groups only the student's) with the student's hidden series. */
  timetable: Timetable;
  /**
   * What changed in that timetable since the student last opened Änderungen: sessions cancelled, held again, moved or added, from
   * today on, by date (`services/changes.ts`). ILIAS's changes are `documents.changes`.
   */
  timetableChanges: readonly SessionChange[];
  /** The courses with parallel groups and the student's group in each, for the group picker on Heute's week. */
  courseGroups: readonly CourseGroups[];
  /** Alma's page "Belegungen", read once a day (`services/enrollments.ts`); null before the first read. */
  enrollments: EnrollmentCheck | null;
  todos: readonly Todo[];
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
  /** Einstellungen › KI-Assistenten (`services/connector/`). */
  connector: ConnectorSnapshot;
  /** Einstellungen › Unterlagen und Daten › Eigener Server (`services/mirror/`, docs/mirror.md). */
  mirror: MirrorSnapshot;
  /**
   * What linked assistants changed in the Lernplan, newest first, kept 7 days or until OK or Rückgängig (`state/assistantChanges.ts`):
   * the line on Heute and in the Lernplan. Also after Trennen, and without a link.
   */
  assistantChanges: readonly AssistantChange[];
  /**
   * The decks linked assistants sent that the app added on its own, newest first, kept 7 days or until OK or Rückgängig
   * (`state/deckArrivals.ts`): the line atop Karteikarten. Also after Trennen, and without a link.
   */
  deckArrivals: readonly DeckArrival[];
}

/** A canteen's plan as last fetched on this device, and how the last fetch went (`services/mensa.ts`). */
export interface MensaPlanState {
  /** From the day of the fetch on; [] when the canteen published none. */
  days: readonly MealDay[];
  /** Entries of the feed the reader couldn't read. */
  skipped: number;
  /** When `days` was fetched; null before the first plan arrived. */
  fetchedAt: number | null;
  /** When the last fetch was tried. */
  checkedAt: number;
  /** How it failed; the plan stays the one from `fetchedAt`. */
  problem: "offline" | "unavailable" | "unrecognised" | null;
}

/** The Mensa page: the canteen picked last, each canteen's last plan, and those being fetched now. */
export interface MensaSnapshot {
  canteen: CanteenId;
  plans: Partial<Record<CanteenId, MensaPlanState>>;
  loading: ReadonlySet<CanteenId>;
}

/**
 * What the student follows among the central dates (the Quellen screen, onboarding, the Termine filter). `study.events` already
 * holds only the dates these let through; a `required` date always comes, except the department's about no module to a student
 * outside it (core `isFollowed`).
 */
export interface InterestsSnapshot extends Interests {
  /** The groups of `quellen.json` and which of their channels the university sync reads. */
  groups: readonly SourceGroup[];
}

/** The module page's two parts in one column: "Überblick" and "Unterlagen". */
export type ModulePart = "overview" | "files";

export interface DeviceSettings {
  appearance: "system" | "light" | "dark";
  /** Whose colours the app wears, in light and in dark: the Obsidian template's (the default), or its own ("Farben wie das App-Symbol"). */
  colourSet: "app" | "obsidian";
  documentStorage: DocumentStorageStatus;
  /** Einstellungen › Mitteilungen: tell the timetable's changes, and ILIAS's. */
  changeNotifications: { timetable: boolean; ilias: boolean; documents: boolean };
  /** The ≡ list's "Module" row shows the semester's modules; folded, it is one row (the default). Kept for the next opening. */
  menuModulesOpen: boolean;
  /**
   * The module page's part in one column (a phone, an iPad in portrait): the one the student used last, on any module; the
   * Unterlagen at first, what a student opens the page for. This device's only, never synced.
   */
  modulePart: ModulePart;
  /** "Mein Studiengang fehlt": the programme the student named, and whether the request went out yet. This device's only. */
  programmeRequest: { programme: string; sent: boolean } | null;
  /** iCloud's. */
  sync: SyncStatus;
  /** Our relay's (docs/sync.md › Backend), with its devices; `supported` false in a build without it. */
  relay: RelayStatus;
}

/**
 * Sync of the student's data between their own devices through iCloud or our relay (docs/sync.md), for Einstellungen › Unterlagen
 * und Daten. "unavailable": the backend can't be used and doesn't say why (iCloud: nobody signed in, or iCloud Drive off for the
 * app); "offline", "removed", "no-key", "paused": the relay's reasons (`SyncReason`: "paused" takes no request at all);
 * "writes-paused": the relay takes no uploads but still lists and reads, so this device receives while its changes wait; "full":
 * no room for this device's files (the student's iCloud storage, the relay's space), so its changes wait on it; "newer-app":
 * another device has a newer app version whose data this one can't read.
 */
export type SyncProblem =
  | "unavailable"
  | "offline"
  | "removed"
  | "no-key"
  | "paused"
  | "writes-paused"
  | "full"
  | "newer-app";

export interface SyncStatus {
  /** This build can sync through this backend (iCloud: the app binary has the module); false: no sync and no switch. */
  supported: boolean;
  /** The student's switch; demo mode never syncs, whatever it says. */
  on: boolean;
  running: boolean;
  /** When a sync last read and wrote everything it had to. */
  lastSyncAt: number | null;
  problem: SyncProblem | null;
}

/** Where the documents live: the setup step, Einstellungen "Speicherort der Unterlagen" and the notice atop Unterlagen. */
export interface DocumentStorageStatus {
  /** The student's choice; null before the setup step asked (the files are on the device then). */
  chosen: "icloud" | "device" | null;
  /** Where the files are now: on the device while iCloud Drive is off, still at the old place while they move. */
  active: "icloud" | "device";
  /** The files are moving to the chosen place ("Verschiebe Unterlagen …"); downloads wait meanwhile. */
  moving: boolean;
  /**
   * "icloud-off": iCloud Drive is off (or nobody is signed in), so the files are on the device for now; "icloud-full": the
   * student's iCloud storage is full, so new files are only on this device until there is room.
   */
  problem: "icloud-off" | "icloud-full" | null;
}

// ---------------------------------------------------------------------------------------------------------------- actions

export interface OwnEventInput {
  title: string;
  category: Extract<StudyEvent["category"], "deadline" | "exam" | "event">;
  moduleCode?: ModuleCode;
  start: IsoDate;
  startMinute?: number;
  endMinute?: number;
  place?: string;
  note?: string;
}

/** A Variante the student answered, with the PO it was answered for: it belongs to that PO alone, and another one asks its own. */
export interface AnsweredTrack {
  id: TrackId;
  of: ProgrammeId;
}

export interface AppActions
  extends ConnectorActions, AssistantChangeActions, DeckArrivalActions, MirrorActions, RelayActions {
  /**
   * The first start's last answers. The write checks the PO held then against this study start (`poForStart`) and keeps the
   * Variante only under the PO it was answered for.
   */
  completeOnboarding(input: { studyStart: SemesterName; track: "open" | AnsweredTrack }): Promise<void>;
  /**
   * The student's edit of the fields `patch` names (`undefined` clears one), also the programme; a track the new programme doesn't
   * have goes back to open. A study start without a programme takes the stored PO along (`poForStart`), inside the write.
   */
  updateProfile(patch: Partial<StudyProfile>): Promise<void>;
  /**
   * The Prüfungsordnung row's choice: dropped when the stored programme is no longer of its family or the stored start no longer
   * allows it.
   */
  choosePo(po: ProgrammeId): Promise<void>;
  /** The picker's part step (Einstellungen): the degree's parts, dropped when the stored programme is no longer `head`. */
  chooseParts(head: ProgrammeId, parts: readonly ProgrammeId[]): Promise<void>;
  /**
   * Einstellungen › Studiengang: a programme family picked. The student's own family keeps its PO; another one takes the PO the
   * stored study start puts the student under, read inside the write.
   */
  chooseFamily(family: ProgrammeFamily): Promise<void>;
  /**
   * An answer of the first start: as `updateProfile`, but a profile the student's other devices hold wins over it (docs/sync.md).
   * Dropped once the stored profile is onboarded.
   */
  answerFirstStart(patch: Partial<StudyProfile>): Promise<void>;
  /**
   * The first start's study start moved on its screen from `from` to `to`: the stored PO follows inside the write (`poForStart`),
   * from the PO the write before left. Dropped once the stored profile is onboarded.
   */
  followFirstStart(from: SemesterName, to: SemesterName): Promise<void>;
  /** "Fehlt etwas?": sends one request with the app version; the sheet keeps the text unless it comes back `sent`. */
  sendSuggestion(input: Omit<SuggestionInput, "appVersion">): Promise<SuggestionResult>;
  /**
   * "Mein Studiengang fehlt": keeps the programme in the student's words and sends it as a "Fehlt etwas?" request, at once or
   * with a later refresh (`services/programmeRequest.ts`). The profile's programme is set apart (`updateProfile`).
   */
  askForProgramme(programme: string): Promise<void>;
  setModuleState(code: ModuleCode, patch: Partial<Omit<ModuleState, "code">>): Promise<void>;
  /** Adds a course the student enters for an `own` block (id null) or replaces one; resolves to its id. */
  saveOwnCourse(id: string | null, input: Omit<OwnCourse, "id">): Promise<string>;
  deleteOwnCourse(id: string): Promise<void>;

  setEventState(eventId: string, patch: { done?: boolean; hidden?: boolean; note?: string | null }): Promise<void>;
  addOwnEvent(input: OwnEventInput): Promise<string>;
  updateOwnEvent(id: string, input: OwnEventInput): Promise<void>;
  deleteOwnEvent(id: string): Promise<void>;
  setSeriesHidden(seriesId: string, hidden: boolean): Promise<void>;
  followGroup(groupId: string, follows: boolean): Promise<void>;
  hideTopic(topic: EventTopic, hidden: boolean): Promise<void>;
  /** The student's exercise or tutorial group of a course (`CourseGroups.key`); null forgets the choice. */
  chooseGroup(courseKey: string, seriesId: string | null): Promise<void>;

  addTodo(input: { text: string; moduleCode?: ModuleCode; due?: IsoDate }): Promise<void>;
  setTodoDone(id: string, done: boolean): Promise<void>;
  deleteTodo(id: string): Promise<void>;

  /** Verifies against the IdP before storing (Keychain, this device only); user name `demo` enters demo mode. */
  saveUniLogin(userName: string, password: string): Promise<LoginOutcome>;
  /** In demo mode this leaves the demo, back to the first start. */
  removeUniLogin(): Promise<void>;
  /**
   * Pull-to-refresh and the "Aktualisieren" button; resolves when done with the outcome of the refresh it started or joined (a
   * pull's indicator shows "failed"), progress in `connections.refresh`. "central" fetches only the central data (the first start,
   * for the interests step).
   */
  refresh(scope?: "all" | "documents" | "central"): Promise<RefreshOutcome>;
  downloadDocument(id: string): Promise<DownloadOutcome>;
  markDocumentsSeen(ids: readonly string[]): Promise<void>;
  /** The student saw these changes (`ChangeInfo.id`): expanded the edit or opened the new thing. */
  markChangesSeen(ids: readonly string[]): Promise<void>;
  /** The student left Änderungen: the timetable's changes it showed (`SessionChange.id`) are seen. */
  markTimetableChangesSeen(ids: readonly string[]): Promise<void>;
  /**
   * The Mensa page is open: fetches the plan of `canteen` (default: the one picked last) when the last fetch is 30 minutes old or
   * from another day; `force` (pull to refresh) fetches anyway. Resolves when done, also when it joined a fetch already running,
   * "failed" when the plan didn't come (the last one stays); the state is in `mensa`.
   */
  loadMensa(canteen?: CanteenId, force?: boolean): Promise<RefreshOutcome>;
  /** The canteen the Mensa page shows, kept for the next visit; loads its plan when due. */
  chooseCanteen(canteen: CanteenId): Promise<void>;
  searchDocuments(query: string): Promise<DocumentSearch>;
  /**
   * Call before opening or sharing a file (`FileRow.uri`): a file iOS evicted from iCloud Drive to save space downloads from iCloud
   * first, up to 30 s. Files on the device are "ready" at once.
   */
  prepareFile(id: string): Promise<PreparedFile>;
  /** The module page's "Eigene Dateien": what is in the module's folder that didn't come from ILIAS; none while the files move. */
  ownFiles(code: ModuleCode): Promise<OwnFileRow[]>;
  /** "Datei hinzufügen": the picked files go into the module's folder; a taken name gets a number, nothing is replaced. */
  addOwnFiles(code: ModuleCode, files: readonly PickedUpload[]): Promise<AddedFiles>;
  /** `prepareFile` for an own file. */
  prepareOwnFile(path: string): Promise<PreparedFile>;

  setAppearance(appearance: DeviceSettings["appearance"]): Promise<void>;
  /** Einstellungen › Darstellung: the app and its widgets change at once. */
  setColourSet(colourSet: DeviceSettings["colourSet"]): Promise<void>;
  /**
   * The setup step and Einstellungen: the documents go to iCloud Drive or stay on the device. The files move (the student's own
   * and edited ones too, nothing downloads from ILIAS again); resolves when they have, or when iCloud Drive isn't usable (then
   * `settings.documentStorage.problem` says why, and they move once it is).
   */
  setDocumentStorage(root: "icloud" | "device"): Promise<void>;
  /**
   * Einstellungen › Unterlagen und Daten: sync with the student's other devices on or off. On syncs at once; off stops reading and
   * writing, and nothing in iCloud is deleted.
   */
  setSync(on: boolean): Promise<void>;
  setNotifications(on: boolean): Promise<void>;
  /** Einstellungen › Mitteilungen: one kind of change on or off. */
  setChangeNotifications(kind: "timetable" | "ilias" | "documents", on: boolean): Promise<void>;
  /** ≡'s "Module" row folded or unfolded; the list opens that way next time. */
  setMenuModulesOpen(open: boolean): Promise<void>;
  /** The module page's part chosen in one column; the next module page opens on it. */
  setModulePart(part: ModulePart): Promise<void>;

  addDeck(input: { title: string; moduleCode: ModuleCode | null }): Promise<DeckId>;
  updateDeck(deckId: DeckId, patch: DeckPatch): Promise<void>;
  /** The deck and its cards go; their learning history stays and returns with a re-import. */
  deleteDeck(deckId: DeckId): Promise<void>;
  /** Leaving a deck made in one tap: it goes if it still has no card (Philip, 24.11.: an empty deck stayed after a stray tap). */
  discardEmptyDeck(deckId: DeckId): Promise<void>;
  /** Aussetzen, Fortsetzen (also clears the leech mark), Zurücksetzen, Bis morgen zurückstellen. */
  setCard(cardId: string, action: CardAction): Promise<void>;
  /** "Noch 10 neue": the next ten new cards a daily limit holds back, in a deck or anywhere; resolves to how many. */
  moreNewCards(deckId?: DeckId): Promise<number>;
  /** Lernoptionen, from now on: cards keep their dates, the next ratings and today's plan use the new values. */
  setLearningOptions(patch: Partial<EditableOptions>): Promise<void>;
  addNote(deckId: DeckId, input: NoteInput): Promise<void>;
  updateNote(noteId: string, input: NoteInput): Promise<void>;
  deleteNote(noteId: string): Promise<void>;
  /** "Rückgängig" after deleteNote: the card comes back as it was, with its review history. */
  restoreNote(noteId: string): Promise<void>;
  previewImport(deckId: DeckId, text: string): Promise<ImportPreview>;
  /** The deck notes (`Karteikarten/*.md`) and review logs (`System/Daten/Karteikarten/*.jsonl`) of an Obsidian vault. */
  previewObsidianImport(files: readonly ObsidianFile[]): Promise<ObsidianImportPreview>;
  startLearning(scope: LearningScope): Promise<LearningSession>;
  setTick(moduleCode: ModuleCode, chapterKey: string, done: boolean): Promise<void>;
  /**
   * The chapter sheet's "verstanden" for a chapter or sub-chapter, by the rules an assistant's change follows too
   * (`understoodGroup`): unticking a chapter unticks its sub-chapters, and so on.
   */
  setUnderstood(moduleCode: ModuleCode, chapterKey: string, done: boolean): Promise<void>;
  /** The Postfach's mailbox, or why there is none (`services/mail.ts`). */
  mailAccess(): Promise<MailAccess>;
  /** Writes an opened attachment into the cache; its URI opens in the preview and the share sheet. */
  cacheMailAttachment(fileName: string, bytes: Uint8Array): Promise<{ path: string; uri: string }>;
  /** Deletes the cached attachments a mail page opened. */
  clearMailAttachments(paths: readonly string[]): Promise<void>;
  /** The address the student's mails go out from on this device, once chosen. */
  mailFrom(): Promise<string | null>;
  setMailFrom(address: string): Promise<void>;
  /** "Lernzeit heute": the study minutes of today only. */
  setDailyMinutes(minutes: number): Promise<void>;
  setPlanSettings(patch: Partial<PlanSettings>): Promise<void>;
  /** Heute's check on a row: ticks what it covers and keeps it in today's record (`planActions.checkToday`). */
  checkToday(pick: TodayPick, checked: boolean): Promise<void>;
  /** "Lernplan anlegen" / "Kapitel bearbeiten": the text as the module's own list (`planActions.saveOwnList`); the list before. */
  saveChapterList(input: ChapterListInput): Promise<OwnList | null>;
  /** "Rückgängig": the own list as it was, or none. */
  restoreChapterList(id: { moduleCode: ModuleCode; semester: SemesterName }, list: OwnList | null): Promise<void>;
  /** "Eigene Liste löschen"; the list before. */
  deleteChapterList(id: { moduleCode: ModuleCode; semester: SemesterName }): Promise<OwnList | null>;
  /** Switch between the own and the central list, keep the own one, or move its plan start; how many ticks found no chapter. */
  updateChapterList(
    id: { moduleCode: ModuleCode; semester: SemesterName },
    patch: { active?: boolean; kept?: boolean; since?: IsoDate | null },
  ): Promise<number>;
  /** What the device has that reads as the module's chapters, best first (`services/chapterSuggestions.ts`); changes nothing. */
  chapterSuggestions(moduleCode: ModuleCode): Promise<ListSuggestion[]>;
}

// ---------------------------------------------------------------------------------------------------------------- store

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
