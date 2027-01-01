/**
 * Cohesive domain sub-objects of `Runtime` and the injected dependencies (`AppStoreDeps`) passed to `createAppStore`.
 * Splitting these contracts out of `runtime.ts` keeps each domain's working state explicit and `runtime.ts` focused on
 * university transport helpers and device-value persistence.
 */
import type {
  Clock,
  CourseMembership,
  HttpBytes,
  PostJson,
  ProgrammeCatalog,
  SemesterCalendar,
  WidgetSnapshot,
} from "@studium-autopilot/core";
import type { DemoNetwork, DemoScenarios, DemoTransport, DemoVariant } from "@studium-autopilot/demo";
import type {
  CanteenId,
  HostContact,
  IliasGroup,
  MailSockets,
  PageTexts,
  Placing,
  RunQueue,
  Sleep,
  TimeoutProbe,
  Transfers,
  Transport,
} from "@studium-autopilot/uni";
import type { Db } from "../data/db";
import type { DeviceValues, SyncKey } from "../data/deviceRepo";
import type { SqlDocumentStore } from "../data/documentRepo";
import type { LearningState } from "../data/learningRepo";
import type { ReferenceState } from "../data/referenceRepo";
import type { AppSearchIndex } from "../data/searchIndex";
import type { Stamper } from "../data/stamp";
import type { UserState } from "../data/userRepo";
import type { Credentials, SecretStore } from "../native/credentials";
import type { DeviceMarker, ICloudDrive } from "../native/documentFiles";
import type { AppFileSystem } from "../native/files";
import type { Notifier } from "../native/notifier";
import type { NotionDeps } from "../native/notionHttp";
import type { ConnectionsSnapshot, RefreshOutcome } from "../state/connections";
import type { DocumentsSnapshot } from "../state/documents";
import type { LearningSession } from "../state/learning";
import type { BackgroundTime } from "./backgroundHold";
import type { ConnectorDeps } from "./connector/deps";
import type { DataUse } from "./dataUse";
import type { OpenAnswers } from "./notificationAnswer";
import type { HeldDeck } from "./connector/decks";
import type { MirrorDeps } from "./mirror/deps";
import type { NotionTurn } from "./notion/sync";
import type { NotionProgress } from "./notion/view";
import type { RelayKeeper } from "./relay/keeper";
import type { SyncBackend } from "./sync/backend";
import type { Throttles } from "./uniAccess";
import type { WidgetLearning } from "./widgetLearning";

export interface AppStoreDeps {
  clock: Clock;
  openDb(): Promise<Db>;
  /** The search index's database, a file of its own outside the backup. */
  openSearchDb(): Promise<Db>;
  secrets: SecretStore;
  /** The live university transport (expo/fetch); demo mode replaces it with the fake university. */
  transport: Transport;
  /** Plain GET for the central data, without cookies. */
  centralGet(url: string): Promise<HttpBytes>;
  /** Plain JSON POST for "Fehlt etwas?", without cookies; absent in tests, where a request can't go out. */
  postJson?: PostJson;
  sha256(bytes: Uint8Array): Promise<string> | string;
  utf8(bytes: Uint8Array): string;
  files: AppFileSystem;
  /** Keeps downloaded files out of iCloud backup; absent in tests. */
  excludeFromBackup?(uris: readonly string[]): Promise<void>;
  /** Missing in a fresh or restored container (`native/documentFiles.ts`); absent in tests. */
  deviceMarker?: DeviceMarker;
  /** The app's folder in iCloud Drive (`native/documentFiles.ts`); absent in tests. */
  iCloud?: ICloudDrive;
  /** TLS sockets to the uni's mail servers (`native/mailSockets.ts`); null in a binary without the module, absent in tests. */
  mailSockets?: MailSockets | null;
  /** PDF page text (PDFKit); without it changed pages read as unknown. */
  pageTexts?: PageTexts;
  notifier: Notifier;
  /** Resolves once the system's question about notifications may stand over the app's screens; absent where nothing holds it. */
  questionMayCome?(): Promise<void>;
  /** Writes the widgets' data (expo-widgets); absent where there are no widgets (tests, web). */
  widgets?(snapshot: WidgetSnapshot, learning: WidgetLearning, colourSet: DeviceValues["colourSet"]): void;
  /** Crypto-backed numbers in [0, 1), for ids. */
  random(): number;
  /** False while iOS runs the app in the background only (to run the background task): no refresh at start then. */
  inForeground(): boolean;
  /** iOS's time after leaving (`native/backgroundTime.ts`); null or absent where there is none. */
  backgroundTime?: BackgroundTime | null;
  /** What the network the device uses now costs the student (`native/dataUse.ts`); absent: nothing. */
  dataUse?(): DataUse;
  /** The platform runs no background refresh (the Windows app): foreground refresh syncs documents without a time budget. */
  noBackgroundRefresh?: true;
  /** How often the open app looks whether a refresh is due; absent in tests. */
  refreshWhileOpenEveryMs?: number;
  /** Minimum interval between foreground relay syncs on platforms with frequent focus changes (Windows). */
  relayForegroundEveryMs?: number;
  appVersion: string;
  demoNetwork?: DemoNetwork;
  demoVariant?: DemoVariant;
  demoScenarios?: DemoScenarios;
  sleep?: Sleep;
  connector?: ConnectorDeps;
  mirror?: MirrorDeps;
  notion?: NotionDeps;
  sync?: SyncBackend;
  relay?: SyncBackend;
  relaySetup?: RelayKeeper;
  /** A refresh step failed unexpectedly (kept the old state, showed "server"): for logs and tests. Never carries secrets. */
  onError?(error: unknown, step: string): void;
}

export type RefreshStatus = ConnectionsSnapshot["refresh"];

export interface LoginStatus {
  userName: string | null;
  /** A password is in the Keychain (demo mode: always). */
  stored: boolean;
  checking: boolean;
}

/** Documents, search index, storage settlement, and ILIAS course/group views. */
export interface DocumentsRuntime {
  readonly store: SqlDocumentStore;
  readonly search: AppSearchIndex;
  snapshot: DocumentsSnapshot;
  /** Counts document view builds, so a slower earlier build never replaces a later one. */
  build: number;
  /** The catalog the last view build that landed read the groups' modules with; null before the launch's first one. */
  viewCatalog: ProgrammeCatalog | null;
  /** The newest view build while it runs and the catalog it reads: a programme change waits for it instead of replacing it. */
  building: { build: number; catalog: ProgrammeCatalog; done: Promise<void> } | null;
  /** Each file's path in the folder, by document id, from the last view build. */
  paths: ReadonlyMap<string, string>;
  /** The student's groups on ILIAS, read with the documents view; the timetable matches them to the parallel groups. */
  iliasGroups: readonly IliasGroup[];
  /** The student's ILIAS courses and groups with a module, read with the documents view, for "Dieses Semester". */
  iliasMemberships: readonly CourseMembership[];
  /** Downloads started by a tap, shown as "downloading" until they end. */
  downloading: ReadonlySet<string>;
  /** Every download that runs, the sync's and the taps': a tap on a file the sync is loading waits for that one. */
  readonly transfers: Transfers;
  /** Syncs and taps change the files' tree, the files and their rows one at a time, on one tree. */
  readonly placing: Placing;
  /** The folders the student opened and no sync has read since (`Attention.opened`). */
  readonly opened: Set<string>;
  /** The visits that wait for their turn or read now, each with its folders (`visitFolders`). */
  readonly visits: Set<readonly string[]>;
  /** One document sync at a time: a refresh's, or the short one of an opened folder. */
  readonly syncs: RunQueue;
  /** The running pass that reads new downloads into the search index, if any. */
  indexing: Promise<void> | null;
  /** The running `settleStorage`, if any: the files move to the folder the student chose. */
  storageSettling: Promise<void> | null;
  /** The launch found a container without the marker but couldn't see the files' folder: their check waits (`adoptContainer`). */
  containerUnchecked: boolean;
}

/** University login, refresh progress, and shared transport/throttle/probe handles. */
export interface UniRuntime {
  login: LoginStatus;
  refresh: RefreshStatus;
  demoTransport: DemoTransport | null;
  throttles: Throttles | null;
  timeoutProbe: TimeoutProbe | null;
  hostContact: HostContact | null;
}

/** In-flight Studierendenwerk meal plan fetches (`services/mensa.ts`). */
export interface MensaRuntime {
  loading: ReadonlySet<CanteenId>;
  loads: ReadonlyMap<CanteenId, Promise<RefreshOutcome>>;
}

/** The number of unread mails, null while not known, and whether this start of the app asked for it (`services/mail.ts`). */
export interface MailRuntime {
  unread: number | null;
  asked: boolean;
}

/** AI connector link state, sent decks, and assistant plan-change coordination. */
export interface ConnectorRuntime {
  linked: boolean;
  sentDecks: ReadonlyMap<string, HeldDeck>;
  decksTaking: ReadonlySet<string>;
  listingsSent: number;
  doneAt: ReadonlyMap<string, number>;
  planApplying: Promise<boolean> | null;
  decksArriving: Promise<boolean> | null;
}

/** Own-server WebDAV mirror push task state (`services/mirror/push.ts`). */
export interface MirrorRuntime {
  pushing: Promise<void> | null;
  abort: AbortController | null;
}

/** The sync with the student's Notion (`services/notion/sync.ts`). */
export interface NotionRuntime {
  running: Promise<void> | null;
  abort: AbortController | null;
  /** The sync asked for next, with the most time any who asked for it has. */
  next: NotionTurn | null;
  progress: NotionProgress | null;
  /** Above 0 no sync starts, whoever asks: the account's data is going, or the store closed (`withoutNotion`). */
  held: number;
  /** The access being renewed: whoever needs it waits for the same one. */
  renewing: Promise<"renewed" | "refused" | "unreachable"> | null;
}

/** Multi-device sync running flags and live learning sessions notified on merge. */
export interface SyncRuntime {
  running: Record<SyncKey, boolean>;
  learningSessions: Set<LearningSession>;
}

export interface Runtime {
  readonly deps: AppStoreDeps;
  /** The catalog of the student's programme; replaced when the programme changes. */
  catalog: ProgrammeCatalog;
  /** The bundled semester calendar; exam periods come from the central data. */
  readonly published: SemesterCalendar;
  readonly db: Db;
  readonly stamper: Stamper;
  readonly credentials: Credentials;
  device: DeviceValues;
  user: UserState;
  reference: ReferenceState;
  learning: LearningState;
  notifications: ConnectionsSnapshot["notifications"];
  readonly answers: OpenAnswers;
  readonly docs: DocumentsRuntime;
  readonly uni: UniRuntime;
  readonly mensa: MensaRuntime;
  readonly mail: MailRuntime;
  readonly connector: ConnectorRuntime;
  readonly mirror: MirrorRuntime;
  readonly notion: NotionRuntime;
  readonly sync: SyncRuntime;
  /** Rebuild the snapshot and tell the screens. */
  changed(): void;
}
