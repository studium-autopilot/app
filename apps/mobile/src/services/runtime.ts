/**
 * The store's working state, shared by the action modules: the open database, in-memory copies of every table (the database is
 * small, so the snapshot is built from memory), and the device-local status. Fields are replaced, never mutated, so the
 * snapshot can memoise on identity. Created once per app by `createAppStore`.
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
import {
  createDemoTransport,
  type DemoNetwork,
  type DemoScenarios,
  type DemoTransport,
  type DemoVariant,
} from "@studium-autopilot/demo";
import {
  createHostContact,
  createSession,
  createTimeoutProbe,
  userAgent,
  type CanteenId,
  type FeedRenewalStore,
  type HostContact,
  type IliasGroup,
  type LoginStateStore,
  type MailSockets,
  type PageTexts,
  type Session,
  type Sleep,
  type TimeoutProbe,
  type Transport,
  type Trigger,
} from "@studium-autopilot/uni";
import type { Db } from "../data/db";
import { saveDeviceValue, saveDeviceValues, type DeviceValues, type SyncKey } from "../data/deviceRepo";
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
import type { ConnectionsSnapshot, RefreshOutcome } from "../state/connections";
import type { LearningSession } from "../state/learning";
import type { ConnectorDeps } from "./connector/deps";
import type { HeldDeck } from "./connector/decks";
import type { MirrorDeps } from "./mirror/deps";
import type { RelayKeeper } from "./relay/keeper";
import type { SyncBackend } from "./sync/backend";
import type { DocumentsSnapshot } from "../state/documents";
import { createThrottles, createUniAccess, type Throttles, type UniAccess } from "./uniAccess";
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
  /** Writes the widgets' data (expo-widgets); absent where there are no widgets (tests, web). */
  widgets?(snapshot: WidgetSnapshot, learning: WidgetLearning, colourSet: DeviceValues["colourSet"]): void;
  /** Crypto-backed numbers in [0, 1), for ids. */
  random(): number;
  /** False while iOS runs the app in the background only (to run the background task): no refresh at start then. */
  inForeground(): boolean;
  /**
   * The platform runs no background refresh (the Windows app): nothing would continue a document sync that a foreground refresh's
   * time budget cut off, so a foreground refresh syncs the documents to the end, without a budget. Absent (iOS, whose background
   * task continues the sync; the web harness): the foreground budget.
   */
  noBackgroundRefresh?: true;
  /**
   * Where the app keeps running while nobody looks at it and no background task refreshes it (the Windows app, minimised or
   * covered): how often it checks whether a refresh is due, as at a foreground (at most every 15 minutes). Absent: only the
   * foreground and the background task refresh.
   */
  refreshWhileOpenEveryMs?: number;
  /**
   * How often coming to the foreground syncs through the relay at most, where the platform's foreground comes far more often than
   * an iPhone's (the Windows app: a window restored or no longer covered, `WINDOW_SYNC_EVERY_MS`). Absent: the relay's timing,
   * once a minute (`RELAY_TIMING`).
   */
  relayForegroundEveryMs?: number;
  appVersion: string;
  /**
   * Where the demo device is once the demo student has synced (`-saNetwork`, screenshot builds and the web harness only): outside
   * the university network ILIAS and Alma time out, offline every host does (`DemoNetwork`, docs/demo.md). Absent: on campus.
   */
  demoNetwork?: DemoNetwork;
  /**
   * The demo's data (web harness only, `?saDemo=worst`): the worst case's long texts and first name for the text-fit sweep
   * (docs/demo.md › Worst case). Absent: the normal demo.
   */
  demoVariant?: DemoVariant;
  /**
   * The web harness's scenarios on top of the demo (`saCentral`, `saMensa`, `saMail`; docs/demo.md › Scenarios): the central data
   * paused or unreadable once the demo student synced, the Studierendenwerk failing, the Postfach empty, with the edge mail, or
   * sending slowly, without its copy or not at all. Absent: none, as on every device.
   */
  demoScenarios?: DemoScenarios;
  sleep?: Sleep;
  /** The AI connector (`services/connector/`); absent where nothing may reach it (most tests). */
  connector?: ConnectorDeps;
  /** The copy of the documents on the student's own server (`services/mirror/`, docs/mirror.md); absent where there is none. */
  mirror?: MirrorDeps;
  /**
   * Where the student's devices exchange their data (`services/sync/`, docs/sync.md): iCloud. Absent in a binary without the
   * module (runtime 5 and older) and in most tests: then nothing syncs and Einstellungen shows no switch.
   */
  sync?: SyncBackend;
  /** Our relay, a second backend beside iCloud with marks of its own (device value `relay`); absent until the app has it. */
  relay?: SyncBackend;
  /**
   * The relay's setup steps with the space's secrets (`services/relay/keeper.ts`): with `relay` from one `relayDeps`, or the Windows
   * main process's through channels; absent without it.
   */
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

export interface Runtime {
  readonly deps: AppStoreDeps;
  /** The catalog of the student's programme; replaced when the programme changes. */
  catalog: ProgrammeCatalog;
  /** The bundled semester calendar; exam periods come from the central data. */
  readonly published: SemesterCalendar;
  readonly db: Db;
  readonly stamper: Stamper;
  readonly credentials: Credentials;
  readonly documentStore: SqlDocumentStore;
  readonly search: AppSearchIndex;
  /** The running pass that reads new downloads into the search index, if any. */
  indexing: Promise<void> | null;
  /** The running `settleStorage`, if any: the files move to the folder the student chose. */
  storageSettling: Promise<void> | null;
  /** The launch found a container without the marker but couldn't see the files' folder: their check waits (`adoptContainer`). */
  containerUnchecked: boolean;
  device: DeviceValues;
  user: UserState;
  reference: ReferenceState;
  learning: LearningState;
  documents: DocumentsSnapshot;
  /** Counts document view builds, so a slower earlier build never replaces a later one. */
  documentsBuild: number;
  /** The catalog the last view build that landed read the groups' modules with; null before the launch's first one. */
  viewCatalog: ProgrammeCatalog | null;
  /** The newest view build while it runs and the catalog it reads: a programme change waits for it instead of replacing it. */
  documentsBuilding: { build: number; catalog: ProgrammeCatalog; done: Promise<void> } | null;
  /** Each file's path in the folder, by document id, from the last view build. */
  documentPaths: ReadonlyMap<string, string>;
  /** The student's groups on ILIAS, read with the documents view; the timetable matches them to the parallel groups. */
  iliasGroups: readonly IliasGroup[];
  /** The student's ILIAS courses and groups with a module, read with the documents view, for "Dieses Semester". */
  iliasMemberships: readonly CourseMembership[];
  /** Downloads started by a tap, shown as "downloading" until they end. */
  downloading: ReadonlySet<string>;
  /** Canteens whose plan is being fetched (`services/mensa.ts`). */
  mensaLoading: ReadonlySet<CanteenId>;
  /** Those fetches, for a pull that joins one. */
  mensaLoads: ReadonlyMap<CanteenId, Promise<RefreshOutcome>>;
  login: LoginStatus;
  refresh: RefreshStatus;
  notifications: ConnectionsSnapshot["notifications"];
  demoTransport: DemoTransport | null;
  throttles: Throttles | null;
  /** Made with the transport of the current mode, shared by every piece of work (`probeOf`). */
  timeoutProbe: TimeoutProbe | null;
  /** When each host last answered, for how long a request waits for its first answer (`contactOf`); per mode, as the probe. */
  hostContact: HostContact | null;
  /** The Keychain holds a live connector link (`services/connector/keychain.ts`), read at launch. */
  connectorLinked: boolean;
  /** The decks an assistant sent, fetched and opened (`services/sentDecks.ts`): in memory only, by deck id. */
  sentDecks: ReadonlyMap<string, HeldDeck>;
  /** The decks whose Übernehmen is running (`services/sentDecks.ts`), so a second one finds them taken. */
  decksTaking: ReadonlySet<string>;
  /** How many listings this run asked the connector for (`services/connector/common.ts#listingSent`). */
  listingsSent: number;
  /**
   * For each deck or plan change done in this run, `listingsSent` at that moment: only a listing asked for after it may drop the id
   * (`heard`). Ids are random, so one map serves both kinds.
   */
  doneAt: ReadonlyMap<string, number>;
  /** The running pass that applies the Lernplan changes listed (`services/connector/planChanges.ts`), if any: one at a time. */
  planApplying: Promise<boolean> | null;
  /** The learning sessions open now: a sync that brought cards or ratings makes them plan again. */
  learningSessions: Set<LearningSession>;
  /** A sync with the other devices runs through that backend (`state/syncWork.ts`). */
  syncRunning: Record<SyncKey, boolean>;
  /** The pass adding sent decks on their own (`connector/deckArrivals.ts`), one at a time. */
  decksArriving: Promise<boolean> | null;
  /** The running push to the student's server (`services/mirror/push.ts`), if any: one at a time. */
  mirrorPushing: Promise<void> | null;
  /** Ends that push (`stopMirrorPush`). */
  mirrorAbort: AbortController | null;
  /** Rebuild the snapshot and tell the screens. */
  changed(): void;
}

export const sleepFor = (rt: Runtime): Sleep =>
  rt.deps.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));

export async function setDevice<K extends keyof DeviceValues>(
  rt: Runtime,
  key: K,
  value: DeviceValues[K],
): Promise<void> {
  rt.device = { ...rt.device, [key]: value };
  await saveDeviceValue(rt.db, key, value);
}

/** Several values in one transaction: a kill keeps all of them or none. */
export async function setDevices(rt: Runtime, values: Partial<DeviceValues>): Promise<void> {
  rt.device = { ...rt.device, ...values };
  await rt.db.transaction((tx) => saveDeviceValues(tx, values));
}

/** The transport of the current mode; the demo transport is made once per demo session. */
function transportOf(rt: Runtime): Transport {
  if (!rt.device.demo) return rt.deps.transport;
  if (!rt.demoTransport) {
    rt.demoTransport = createDemoTransport({
      clock: rt.deps.clock,
      writeFile: (destination, bytes) => rt.deps.files.writeBytes(destination, bytes),
      // A fresh demo shows the first version, then publishes the second ("neue Fassung · S. 2–3"); later launches start at 2.
      documentRevision: rt.device.demoPublished ? 2 : 1,
      // The demo student synced once on campus: the network changes after the first sync published the second version.
      network: () => (rt.device.demoPublished ? (rt.deps.demoNetwork ?? "open") : "open"),
      // Off campus, a host the app gives a short first answer keeps it waiting that long, as the device's would.
      wait: sleepFor(rt),
      ...(rt.deps.demoVariant ? { variant: rt.deps.demoVariant } : {}),
      ...(rt.deps.demoScenarios?.mensa ? { mensa: rt.deps.demoScenarios.mensa } : {}),
    });
  }
  return rt.demoTransport;
}

function throttlesOf(rt: Runtime): Throttles {
  rt.throttles ??= createThrottles(rt.deps.clock, sleepFor(rt), rt.device.demo);
  return rt.throttles;
}

/** Switching between demo and live mode: the next work gets the other transport, throttles, probe and hosts' answers. */
export function resetTransport(rt: Runtime): void {
  rt.demoTransport = null;
  rt.throttles = null;
  rt.timeoutProbe = null;
  rt.hostContact = null;
}

/** When each host last answered (`createHostContact`), shared by the sessions of every piece of work. */
function contactOf(rt: Runtime): HostContact {
  rt.hostContact ??= createHostContact({ clock: rt.deps.clock });
  return rt.hostContact;
}

/** The probe of the university's website (`createTimeoutProbe`) over the current mode's transport. */
function probeOf(rt: Runtime): TimeoutProbe {
  rt.timeoutProbe ??= createTimeoutProbe({
    session: createSession({
      service: "uni-web",
      transport: transportOf(rt),
      throttle: throttlesOf(rt).uniWeb,
      userAgent: userAgent(rt.deps.appVersion),
    }),
    clock: rt.deps.clock,
  });
  return rt.timeoutProbe;
}

export const loginStoreOf = (rt: Runtime): LoginStateStore => ({
  load: async () => rt.device.loginState,
  save: (state) => setDevice(rt, "loginState", state),
});

const renewalStoreOf = (rt: Runtime): FeedRenewalStore => ({
  lastRenewal: async (feed) => rt.device.feedRenewal[feed] ?? null,
  setLastRenewal: (feed, at) => setDevice(rt, "feedRenewal", { ...rt.device.feedRenewal, [feed]: at }),
});

/** The Studierendenwerk's meal plans: public, no login; the demo's invented canteens in demo mode. */
export function mensaSession(rt: Runtime): Session {
  return createSession({
    service: "mensa",
    transport: transportOf(rt),
    throttle: throttlesOf(rt).mensa,
    userAgent: userAgent(rt.deps.appVersion),
    contact: contactOf(rt),
  });
}

/** University access for one piece of work; null without a stored login. */
export function accessOf(
  rt: Runtime,
  trigger: Trigger,
  override?: { userName: string; password: string },
): UniAccess | null {
  const userName = override?.userName ?? rt.login.userName;
  if (!userName || (!override && !rt.login.stored)) return null;
  return createUniAccess({
    transport: transportOf(rt),
    throttles: throttlesOf(rt),
    clock: rt.deps.clock,
    userAgent: userAgent(rt.deps.appVersion),
    userName,
    readPassword: override ? async () => override.password : () => rt.credentials.password(),
    loginStore: loginStoreOf(rt),
    renewalStore: renewalStoreOf(rt),
    trigger,
    probe: probeOf(rt),
    contact: contactOf(rt),
  });
}
