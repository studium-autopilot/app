/**
 * Values that belong to this device only and never sync: device id, appearance and colour set, the notification switch, demo
 * mode, where the documents live, the university login state (the policy wants it per device, next to the Keychain entries), feed
 * renewal times, refresh status, the last read of Alma's page "Belegungen", the canteen the student looks at with the plans last
 * fetched, and the timetable's open changes with the switches for telling them (`services/changes.ts`), and sync's switch and
 * marks (`sync`). Secrets (password, feed links with their tokens) are not here but in the Keychain (`native/credentials.ts`).
 */
import type { IsoDate, SessionChange } from "@studium-autopilot/core";
import {
  DEFAULT_MAX_CONNECTIONS,
  type Connection,
  type PlanEntry,
  type SentDeckEntry,
} from "@studium-autopilot/connector/client";
import {
  DEFAULT_CANTEEN,
  INITIAL_LOGIN_STATE,
  type CanteenId,
  type FeedId,
  type LoginState,
} from "@studium-autopilot/uni";
import type { BarVersion } from "../runtime/bars";
import type { StorageRoot } from "../native/files";
import type { SyncListing } from "../services/sync/backend";
import { EMPTY_STATE, type NotionState } from "@studium-autopilot/notion";
import { NO_MIRROR, type MirrorValues } from "../services/mirror/values";
import { NO_NOTION, type NotionValues } from "../services/notion/values";
import type { AssistantChange } from "../state/assistantChanges";
import type { AssistantSetup } from "../state/assistantSetup";
import type { DeckArrival } from "../state/deckArrivals";
import type { ClosedServices, EnrollmentCheck, FeedsReadAt, RefreshProblem, RefreshRun } from "../state/connections";
import type { DatesView, MensaPlanState, ModulePart, SyncProblem } from "../state/store";

export interface CentralStatus {
  state: "current" | "stale" | "failed" | "paused";
  checkedAt: number | null;
  /** The manifest's `hinweis` while paused or current. */
  notice: string | null;
}

/** Where the student's documents live (`services/documentStorage.ts`). */
export interface DocumentStorage {
  /** The setup step's or Einstellungen' choice; null before the setup step asked (the files are on the device). */
  chosen: StorageRoot | null;
  /** The folder `Documents/…` points at: the device's while iCloud Drive is off, the old one while the files move. */
  active: StorageRoot;
  /** The iCloud account (a hash of its identity token) whose folder holds the files while `active` is "icloud". */
  account: string | null;
  /** A move between the folders started and isn't done: the sync waits for it. */
  moving: boolean;
  problem: "icloud-off" | "icloud-full" | null;
}

/**
 * The device values that hold each backend's switch and marks: `sync` iCloud's, `relay` our relay's. Each
 * backend has its own files, so what was read and written there is marked apart.
 */
export type SyncKey = "sync" | "relay";

/** Sync between the student's devices through one backend (`services/sync/`). Never synced itself. */
export interface SyncValues {
  /** iCloud's: Einstellungen › Unterlagen und Daten, on unless the student turned it off. The relay's: off until set up. */
  on: boolean;
  /** The cloud account the marks below belong to: another account's files are other files. */
  account: string | null;
  /** When a sync last read and wrote everything it had to. */
  lastSyncAt: number | null;
  problem: SyncProblem | null;
  /** Each file as last read (`device/name` → its version): it isn't read again until it changes. */
  read: Readonly<Record<string, string>>;
  /** How the app that set `read` reads the files (core `SYNC_FORMAT`): another app's marks are dropped. Null: none yet. */
  format: number | null;
  /** What this device last wrote: its state file's hash, and each month file's number of events. */
  wroteState: string | null;
  /**
   * The state file's hash a write began with: a launch cut short after the write but before `wroteState` leaves the file at this
   * one. An own state file at neither was written by another device with this id.
   */
  writingState: string | null;
  wroteMonths: Readonly<Record<string, number>>;
  /**
   * The state file's hash that this backend's files already carry though this device didn't write it: its own file as it was,
   * plus rows a merge read from the file that answers for each. That state isn't written again.
   */
  coveredState: string | null;
  /**
   * The last listing of a backend that numbers its listings (the relay), with this device's own writes since: the next sync asks
   * with its `seq` and, told nothing changed, takes these files. Null: the next listing is a full one.
   */
  listed: SyncListing | null;
  /**
   * The relay's: the consent this device agreed to before it set up or joined a space (`RELAY_CONSENT_VERSION`);
   * nothing goes to the relay without it. iCloud's: null, it asks none.
   */
  consent: { version: number; at: number } | null;
  /** The relay's: how many devices its space had when the last full listing or device list said; null: not known (iCloud's). */
  devices: number | null;
  /** The relay's: whether its space was of class `open` when the last full listing said; null: not known (iCloud's). */
  open: boolean | null;
  /**
   * Other devices' month files on this backend that held every event this device holds of their folder and month,
   * by mark (`device/name`): the version then and how many events that was. While a file stays at that version and
   * the events grow past the count, it is written with them without being read again (`licensed`); an entry that isn't licensed
   * (seeded by the update from marks that can't tell a whole read, or a file that held events of another folder too) only drops
   * the file's mark, so it is read once first. Null: the update hasn't seeded them yet.
   */
  carried: Readonly<Record<string, CarriedFile>> | null;
  /** When this device last wrote a folder's current month here (by mark): at most once an hour where writes count (the relay). */
  carriedAt: Readonly<Record<string, number>>;
  /**
   * The other devices' month files (by mark) this device last read here in part, in a newer app's format or unreadable: their
   * folder and month is written to no backend until a read of that file here is whole. Every backend's are read together.
   */
  notWhole: readonly string[];
  /** Since when a file of a folder whose own device writes here has lacked events this device holds (by mark): it waits 1 h. */
  lackingSince: Readonly<Record<string, number>>;
  /** Where writes count (the relay): the other devices' files written on `day` (Berlin), and how many of them current months. */
  carryDay: { day: IsoDate; writes: number; current: number } | null;
}

/** What `SyncValues.carried` keeps of one file. */
export interface CarriedFile {
  version: string;
  count: number;
  licensed: boolean;
}

export const SYNC_DEFAULTS: SyncValues = {
  on: true,
  account: null,
  lastSyncAt: null,
  problem: null,
  read: {},
  format: null,
  wroteState: null,
  writingState: null,
  wroteMonths: {},
  coveredState: null,
  listed: null,
  consent: null,
  devices: null,
  open: null,
  carried: null,
  carriedAt: {},
  notWhole: [],
  lackingSince: {},
  carryDay: null,
};

/** The relay's marks start off: it syncs only once the student set it up. */
export const RELAY_DEFAULTS: SyncValues = { ...SYNC_DEFAULTS, on: false };

/** The marks of what this device wrote to a backend: dropped together when it writes its files anew (another id or account). */
export const NO_OWN_FILES = {
  wroteState: null,
  writingState: null,
  wroteMonths: {},
  coveredState: null,
} as const satisfies Partial<SyncValues>;

/**
 * What this device knows of the other devices' files on a backend beyond their read marks: dropped with the marks when the
 * account or space changes, so nothing learnt of the old files licenses a write of the new ones (`carried` empty, not null: the
 * new files have no marks to seed from).
 */
export const NO_CARRIED = {
  carried: {},
  carriedAt: {},
  notWhole: [],
  lackingSince: {},
} as const satisfies Partial<SyncValues>;

export interface MensaValues {
  /** The canteen the page shows: the one picked last. */
  canteen: CanteenId;
  /** Each canteen's plan as last fetched (`services/mensa.ts`). */
  plans: Partial<Record<CanteenId, MensaPlanState>>;
}

export interface DeviceValues {
  deviceId: string;
  /**
   * The id this database holds in a container whose device marker isn't written yet: the id it was made with there, or took
   * there. Null once the marker is written. With it, a container whose marker
   * can't be written gives its database a new id once, not at every launch.
   */
  unmarkedId: string | null;
  /**
   * The folder the downloaded files were last checked in (`DeviceMarker.folder`, Android's picked folder); null where there is
   * none. Another folder is checked before the next document sync, so its missing files download again, never count as deleted.
   */
  checkedFolder: string | null;
  appearance: "system" | "light" | "dark";
  /**
   * Einstellungen › Darstellung: the Obsidian template's colours, or the app's own. Only the switch stores it, so a device
   * without the value never chose and takes the default, the template's (`DEFAULT_COLOUR_SET` in `ui/palette.ts`; until 17.11.
   * the app's own). A stored value is a choice and stays, also an "app" stored back when that was the default: only turning
   * the switch on and off again wrote it.
   */
  colourSet: "app" | "obsidian";
  /** The student's switch in Einstellungen. */
  notificationsOn: boolean;
  demo: boolean;
  /** Demo mode was entered and its student isn't stored yet (`enterDemo`); a sign-in then sets the demo up again. */
  demoSettingUp: boolean;
  /** Demo mode showed revision 1 and published revision 2 ("neue Fassung · S. 2–3"); later launches start with revision 2. */
  demoPublished: boolean;
  /**
   * After publishing, the demo compared its Alma timetable once, so the cancelled and the moved lecture are open changes; until
   * then every Alma read compares, also one of a later launch when the app was killed in between.
   */
  demoTimetableCompared: boolean;
  documentStorage: DocumentStorage;
  loginState: LoginState;
  feedRenewal: Partial<Record<FeedId, number>>;
  lastSuccessAt: number | null;
  /** Null on an install from before it was kept: then the run log says it (`openRuntime`). */
  feedsReadAt: FeedsReadAt | null;
  lastProblem: RefreshProblem | null;
  /** With `lastProblem` "vpn-required": the services that refresh found closed. */
  lastClosed: ClosedServices | null;
  /** When the last refresh of any kind started, for the 15-minute rule of app start and foreground. */
  lastRefreshAt: number | null;
  /**
   * Refreshes started since one last ended, with or without a problem. One at a launch was killed on the way (the app swiped
   * away during the demo's first refresh): that launch refreshes once more. More keep dying (a crash): the 15 minutes hold.
   */
  unfinishedRefreshes: number;
  /** The last finished refreshes, newest first: when the background task really ran (Einstellungen). */
  refreshRuns: readonly RefreshRun[];
  central: CentralStatus;
  /** `CENTRAL_READER_VERSION` of the reader that stored the central data (0: none yet). */
  centralReader: number;
  /** `CENTRAL_READER_VERSION` that stored the current `quellen.json` row (0: pre-21 or none yet). */
  sourceGroupsReader: number;
  enrollments: EnrollmentCheck | null;
  mensa: MensaValues;
  /** The timetable's changes the student hasn't seen in Änderungen, of today and later (`mergeChanges`). */
  sessionChanges: readonly SessionChange[];
  /** `ALMA_TIMETABLE_READER` of the reader that stored the Alma timetable (0: none yet); another one's first read is a baseline. */
  almaReader: number;
  /** Einstellungen › Mitteilungen: tell cancellations and moves, changes in ILIAS, and new documents. */
  changeNotifications: ChangeNotifications;
  /**
   * The mandatory dates as the last refresh that could ring saw them, to tell what a later one moved (`services/dateChanges.ts`),
   * with the central reader that read them: another reader's first read is a baseline. Null before the first.
   */
  remindedDates: { reader: number; marks: readonly RemindedMark[] } | null;
  /** The sidebar shows the semester's modules under Studium. */
  sidebarModules: boolean;
  /** The sidebar the student chose; null: by the window's width. */
  sidebar: "wide" | "narrow" | null;
  /** The bar's version the student tries (`runtime/bars.ts`, `BAR_TRIAL`); null: the app's. */
  barVersion: BarVersion | null;
  /** The module page's part in one column, the one the student used last, on any module: "Überblick" or "Unterlagen". */
  modulePart: ModulePart;
  /** Termine's switch "Pflicht | Alles". */
  datesView: DatesView;
  /**
   * The programme the student asked for at "Mein Studiengang fehlt", kept until the request went out (`sentAt`) and after, for
   * its name in Deine Angaben (`services/programmeRequest.ts`). This device's only: the profile syncs just `other`.
   */
  programmeRequest: ProgrammeRequest | null;
  /** The AI connector's state on this device; its key and upload secret are in the Keychain (`services/connector/keychain.ts`). */
  connector: ConnectorValues;
  /**
   * When the student last put away Heute's card asking to link an assistant (`state/assistantReminder.ts`); null: never. Not part
   * of `connector`, so "Alle trennen und löschen" doesn't bring the card back at once.
   */
  assistantReminder: number | null;
  /** Where the student stands in "KI-Assistent verbinden" (`state/assistantSetup.ts`); null: nothing begun. */
  assistantSetup: AssistantSetup | null;
  /** The student put away Heute's card asking for the Uni-Login (`LoginCard`): it stays away on this device. */
  loginCardPutAway: boolean;
  /**
   * What linked assistants changed in the Lernplan, newest first, for the line with Rückgängig (`services/assistantChanges.ts`):
   * not part of `connector`, so Trennen and a link the server forgot leave it.
   */
  assistantChanges: readonly AssistantChange[];
  sync: SyncValues;
  /** Our relay's switch and marks, as `sync` is iCloud's. */
  relay: SyncValues;
  /**
   * The decks linked assistants sent that the app added on its own, newest first, for the line atop Karteikarten with Rückgängig
   * (`services/connector/deckArrivals.ts`): not part of `connector`, as `assistantChanges`.
   */
  deckArrivals: readonly DeckArrival[];
  /** The copy of the documents on the student's own server (`services/mirror/`); its password is in the Keychain. */
  mirror: MirrorValues;
  /** The link to the student's Notion (`services/notion/`); its access is in the Keychain. */
  notion: NotionValues;
  /** What both sides last agreed on, row by row (`packages/notion/src/state.ts`). */
  notionRows: NotionState;
}

export interface ProgrammeRequest {
  /** The programme in the student's words. */
  programme: string;
  /** When the request arrived; null while it waits for a connection. */
  sentAt: number | null;
  /** Non-retryable refusal (4xx other than 408, or invalid body): keeps the name without retrying or claiming it was sent. */
  refused?: true;
}

/** What a refresh stored of a mandatory date it reminds of (`services/dateChanges.ts`), keyed by what stays when the date moves. */
export interface RemindedMark {
  key: string;
  from?: IsoDate;
  until?: IsoDate;
  minute?: number;
  place?: string;
  /** The source called the date an estimate: its real date is no move. */
  estimated?: true;
}

export interface ConnectorValues {
  /** When the student agreed to the consent sheet; null: never, or since "Alle trennen und löschen". */
  consentedAt: number | null;
  /** The connections as the server last listed them (`/v1/*` answers). */
  connections: readonly Connection[];
  /** The link's places for connections, as the server last said. */
  maxConnections: number;
  /** The last answer from the server of any kind, the last upload, and its content hash (`contactPlan.ts`). */
  contactAt: number | null;
  uploadAt: number | null;
  uploadHash: string | null;
  /** Uploads on `uploadDay` (Berlin), against the app's own daily cap. */
  uploadDay: IsoDate | null;
  uploads: number;
  /** No upload before this (a 429's `retry-after`, or the app's own spacing). */
  waitUntil: number | null;
  /** When the server deletes the link unless the app sends something before (`GET /v1/link`). */
  deletedAfter: number | null;
  /** The last transfer's problem, null after one that worked. */
  problem: ConnectorProblem | null;
  /** "Alle trennen und löschen" waits for the server (offline): the credential is kept to delete with (`connector.delete`). */
  deleting: boolean;
  /** The decks an assistant sent, as the server last listed them (at most one); a taken or discarded one stays until a listing drops it. */
  decks: readonly SentDeckEntry[];
  /**
   * Decks the student took or discarded: never offered again, also while their `DELETE` waits (offline), so none is imported twice.
   * An id goes once a listing no longer names it; while one does, the `DELETE` is tried again (`services/connector/decks.ts`).
   */
  decksDone: readonly string[];
  /**
   * The consent the student agreed to or was told of (`CONSENT_VERSION`); null without a link. A link from before decks could be
   * sent has 1: the app tells that student once what an assistant can now send.
   */
  consentVersion: number | null;
  /** The Lernplan changes an assistant sent, as the server last listed them (oldest first); applied ones as `decks`. */
  plan: readonly PlanEntry[];
  /**
   * Changes applied (or found broken): never applied again, also while their `DELETE` waits; an id goes as a deck's does
   * (`services/connector/planChanges.ts`, `common.ts#keptDone`).
   */
  planDone: readonly string[];
  /**
   * When the app applied a change the uploads haven't carried yet: the next upload may follow at once, not after 30 minutes; an
   * upload clears it (`contactPlan.ts`).
   */
  appliedAt: number | null;
  /**
   * The latest `sent` of a change applied: changes apply oldest first, so one sent before it comes from a connection confirmed
   * late and applies conservatively (`services/planOutcome.ts#planOutcome`).
   */
  appliedSent: number | null;
  /** The documents' text for the assistant (`services/connector/documentText.ts`); goes with the link. */
  text: DocumentTextValues;
  /** The flashcards for the assistant (`services/connector/cardPack.ts`); goes with the link. */
  cards: CardPackValues;
}

/**
 * A pack on the connector beside the snapshot (docs/connector.md): the last one the server took, by its content hash, and the
 * app's own spacing and daily cap.
 */
export interface PackValues {
  /** The content hash of the last pack the server took, when the app sent it, and the server's time of it. */
  hash: string | null;
  sentAt: number | null;
  at: number | null;
  /** Uploads on `day` (Berlin), against the app's own daily cap. */
  day: IsoDate | null;
  uploads: number;
  /** No upload before this (a 429's `retry-after`, or a server that keeps no such pack yet). */
  waitUntil: number | null;
  problem: PackProblem | null;
}

/** `off`: this server keeps none (yet); `too-large`: not even the first document or the decks' names fit; `app`: building or sealing threw. */
export type PackProblem = "offline" | "server" | "off" | "too-large" | "app";

/** The documents' text, part of the link from consent 5. */
export interface DocumentTextValues extends PackValues {
  /** In that pack, and left out of it for its cap (the oldest). */
  documents: number;
  left: number;
  bytes: number;
}

/** The flashcards, part of the link from consent 8. */
export interface CardPackValues extends PackValues {
  /** Decks in that pack with their cards, and left out of it for its cap. */
  decks: number;
  left: number;
}

const NO_PACK: PackValues = {
  hash: null,
  sentAt: null,
  at: null,
  day: null,
  uploads: 0,
  waitUntil: null,
  problem: null,
};
export const NO_DOCUMENT_TEXT: DocumentTextValues = { ...NO_PACK, documents: 0, left: 0, bytes: 0 };
export const NO_CARD_PACK: CardPackValues = { ...NO_PACK, decks: 0, left: 0 };

/** `app`: building or sealing the snapshot threw on this device (`send.ts`), so nothing reaches the assistant until it works. */
export type ConnectorProblem = "offline" | "server" | "too-large" | "app";

export interface ChangeNotifications {
  timetable: boolean;
  ilias: boolean;
  /** "Neue Unterlagen" after a background refresh. */
  documents: boolean;
}

export const NO_CONNECTOR: ConnectorValues = {
  consentedAt: null,
  connections: [],
  maxConnections: DEFAULT_MAX_CONNECTIONS,
  contactAt: null,
  uploadAt: null,
  uploadHash: null,
  uploadDay: null,
  uploads: 0,
  waitUntil: null,
  deletedAfter: null,
  problem: null,
  deleting: false,
  decks: [],
  decksDone: [],
  consentVersion: null,
  plan: [],
  planDone: [],
  appliedAt: null,
  appliedSent: null,
  text: NO_DOCUMENT_TEXT,
  cards: NO_CARD_PACK,
};

export const DEVICE_DEFAULTS: Omit<DeviceValues, "deviceId"> = {
  unmarkedId: null,
  checkedFolder: null,
  appearance: "system",
  colourSet: "obsidian",
  notificationsOn: true,
  demo: false,
  demoSettingUp: false,
  demoPublished: false,
  demoTimetableCompared: false,
  documentStorage: { chosen: null, active: "device", account: null, moving: false, problem: null },
  loginState: INITIAL_LOGIN_STATE,
  feedRenewal: {},
  lastSuccessAt: null,
  feedsReadAt: null,
  lastProblem: null,
  lastClosed: null,
  lastRefreshAt: null,
  unfinishedRefreshes: 0,
  refreshRuns: [],
  central: { state: "stale", checkedAt: null, notice: null },
  centralReader: 0,
  sourceGroupsReader: 0,
  enrollments: null,
  mensa: { canteen: DEFAULT_CANTEEN, plans: {} },
  sessionChanges: [],
  almaReader: 0,
  changeNotifications: { timetable: true, ilias: true, documents: true },
  remindedDates: null,
  sidebarModules: true,
  sidebar: null,
  barVersion: null,
  modulePart: "files",
  datesView: "required",
  programmeRequest: null,
  connector: NO_CONNECTOR,
  assistantReminder: null,
  assistantSetup: null,
  loginCardPutAway: false,
  assistantChanges: [],
  sync: SYNC_DEFAULTS,
  relay: RELAY_DEFAULTS,
  deckArrivals: [],
  mirror: NO_MIRROR,
  notion: NO_NOTION,
  notionRows: EMPTY_STATE,
};

/** Loads every value; `newDeviceId` names this device the first time (learning event ids start with it, core `eventId`). */
