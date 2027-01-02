/**
 * The Windows app only (`apps/desktop`, docs/desktop.md): what its preload hands the web export as `window.studiumDesktop`. The
 * contract between the renderer (`desktopDeps.ts`) and Electron's main process, which owns the university sessions, the database
 * files, the secrets and the student's folder. Types only: the iOS bundle never imports this file, the web bundle only through
 * `expoDeps.web.ts`.
 *
 * Narrow on purpose: no call takes a free URL to an arbitrary host or a path on the disk. Uni requests go through the main
 * process's own sessions (allowlist, throttles, login rules), file paths are the app's relative paths (`Documents/…`, `tmp/…`)
 * confined to the student's folder and the app's temporary folder, and the stored password never comes back: reading it gives a
 * placeholder the main process swaps for the password inside the login form POST only.
 *
 * `apps/desktop` imports this file too, so it imports nothing of the app but types: the sync's (`services/sync/backend.ts`, which
 * imports nothing itself) and the relay keeper's outcomes (`services/relay/keeper.ts`). The shapes below match `SqlParams` (`data/db.ts`), `FolderEntry` and `LocalState` (`documentFiles.ts`),
 * which the typecheck of `desktopDeps.ts` holds them to.
 */
import type {
  DownloadResponse,
  MailServer,
  TextResponse,
  TransportRequest,
  UniErrorKind,
} from "@studium-autopilot/uni";
import type {
  CodeOutcome,
  CreateOutcome,
  JoinOutcome,
  MembersOutcome,
  RelayOutcome,
  RemoveOutcome,
} from "./relay/keeper";
import type { LiveState, SyncAvailability, SyncFile, SyncList, SyncRead, SyncWrite } from "./syncBackend";

type SqlParams = readonly (string | number | null | Uint8Array)[];
type FolderEntry = { name: string; directory: boolean };
type LocalState = "local" | "missing" | "pending" | "failed";

export const DESKTOP_BRIDGE_NAME = "studiumDesktop";

/**
 * Where the Postfach keeps opened attachments (`MAIL_CACHE_DIR` in `services/mail.ts`): in the Windows app a folder of its
 * own in Windows' temporary folder (`apps/desktop/src/main/profile.ts`), never the student's folder. Only files there and in the
 * student's folder open.
 */
export const DESKTOP_ATTACHMENTS = "tmp/postfach";

/**
 * The secrets the renderer can't name (`secrets.get`, `set`, `delete` refuse them, in either letter case): the sync relay's items,
 * `relay.space` with the space key S and the device token T among them, which the main process alone reads (› `DesktopRelay`), and the
 * addresses of the student's own server they confirmed (› `DesktopMirror`).
 */
export const MAIN_PROCESS_SECRET = /^(?:relay|main)\./i;

/**
 * How often the Windows app's window coming to the front syncs through the relay at most: the focus (the main process's
 * `idleSync.ts`) and the page shown again (a restore from the taskbar, or a window that covered it gone: the page's foreground).
 * Once a minute, a student who switches windows all day would pass the device's 400 requests a day (docs/relay.md › Limits).
 */
export const WINDOW_SYNC_EVERY_MS = 5 * 60_000;

/**
 * A uni request as it crosses to the main process: the transport request without its signal (`abort` stands for it) and its
 * `onAnswer` (`onAnswered` stands for it), which can't cross.
 */
export type WireRequest = Omit<TransportRequest, "signal" | "onAnswer">;
export type WireDownload = WireRequest & { destination: string };

/** A `UniError` as it crosses back; the renderer throws it again as one. */
export interface WireError {
  kind: UniErrorKind;
  host: string;
  status: number | null;
}

export type Wired<T> = { ok: true; value: T } | { ok: false; error: WireError };

/** The app's two database files: its data and the search index (`AppStoreDeps.openDb`, `openSearchDb`). */
export const DESKTOP_DB_NAMES = ["app", "search"] as const;
export type DesktopDbName = (typeof DESKTOP_DB_NAMES)[number];

export interface DesktopUni {
  /** `id` names the request for `abort`; one per request, chosen by the renderer. */
  text(id: number, request: WireRequest): Promise<Wired<TextResponse>>;
  download(id: number, request: WireDownload): Promise<Wired<DownloadResponse>>;
  abort(id: number): Promise<void>;
  clearCookies(hosts: readonly string[]): Promise<void>;
  /** Runs `listener` with a request's id as the university's answer to it arrives, before its body; returns the unsubscribe. */
  onAnswered(listener: (id: number) => void): () => void;
}

/**
 * The Postfach's two connections (`MailSockets`), made by the main process: the renderer names the server, never a host. A
 * connection is a number; `close` ends it. The stored password never crosses: the renderer's login carries the placeholder, which
 * the main process replaces inside the PLAIN login on a TLS connection only, and masks in what comes back.
 */
export interface DesktopMail {
  open(server: MailServer): Promise<Wired<number>>;
  write(id: number, bytes: Uint8Array): Promise<Wired<null>>;
  read(id: number, timeoutMs: number): Promise<Wired<Uint8Array | null>>;
  startTls(id: number): Promise<Wired<null>>;
  close(id: number): Promise<void>;
}

/**
 * The central data's plain GET (`AppStoreDeps.centralGet`), sent by the main process: only the URLs `fetchCentralData` builds on
 * `CENTRAL_BASE_URL` (the manifest and the files the app reads), redirects included, without cookies or the student's anything.
 */
export interface DesktopCentral {
  get(url: string): Promise<Wired<{ status: number; bytes: Uint8Array }>>;
}

/**
 * "Fehlt etwas?" (`AppStoreDeps.postJson`), sent by the main process: the page gives the body, never an address, and it goes to the
 * phones' receiver (`SUGGESTION_URL`) alone.
 */
export interface DesktopSuggestions {
  /** The receiver's HTTP status, or null when nothing arrived there. */
  send(json: string): Promise<number | null>;
}

/** One call to the connector as the page asks for it: a path below `/v1/`, never an address. */
export interface DesktopConnectorRequest {
  method: "GET" | "POST" | "PUT" | "DELETE";
  path: string;
  headers: Readonly<Record<string, string>>;
  body?: string | Uint8Array;
}

/**
 * The AI connector (docs/connector.md), sent by the main process to `CONNECTOR_ORIGIN` alone and never to the sync relay below it
 * (`/v1/sync/`), whose secrets are the main process's.
 */
export interface DesktopConnector {
  /** The server's answer, or null when none came (`AppHttp`). */
  send(request: DesktopConnectorRequest): Promise<{ status: number; body: string; retryAfter: number | null } | null>;
}

export interface DesktopDb {
  /** Opens (or returns the open) file and gives its handle. */
  open(name: DesktopDbName): Promise<number>;
  exec(handle: number, sql: string): Promise<void>;
  run(handle: number, sql: string, params: SqlParams): Promise<number>;
  all<T>(handle: number, sql: string, params: SqlParams): Promise<T[]>;
  get<T>(handle: number, sql: string, params: SqlParams): Promise<T | null>;
  close(handle: number): Promise<void>;
}

export interface DesktopSecrets {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  delete(key: string): Promise<void>;
}

/** `AppFileSystem` without what the renderer answers itself (`uri`, the storage root) and with the writer split into calls. */
export interface DesktopFiles {
  exists(path: string): Promise<boolean>;
  list(path: string): Promise<FolderEntry[] | null>;
  mkdir(path: string): Promise<void>;
  move(from: string, to: string): Promise<void>;
  adopt(path: string): Promise<void>;
  remove(path: string): Promise<void>;
  size(path: string): Promise<number | null>;
  modifiedAt(path: string): Promise<number | null>;
  hashFile(path: string): Promise<string>;
  removeEmptyDirectory(path: string): Promise<void>;
  stat(path: string): Promise<{ size: number | null; modifiedAt: number | null } | null>;
  readBytes(path: string): Promise<Uint8Array>;
  writeBytes(path: string, bytes: Uint8Array): Promise<void>;
  ensureLocal(path: string): Promise<LocalState>;
  /** The text of each page of a PDF, "" for a page without any; null when the file can't be read as one (`PageTexts`). */
  pageTexts(path: string): Promise<string[] | null>;
  removeTree(path: string): Promise<void>;
  /** Truncates the file and gives a handle for `writeChunk` and `closeWriter`. */
  openWriter(path: string): Promise<number>;
  writeChunk(writer: number, bytes: Uint8Array): Promise<void>;
  closeWriter(writer: number): Promise<void>;
  /**
   * Opens a file of the student's folder or a mail attachment (its `file://` URI, as `uri` gives it) with the program Windows has
   * for it, as a double click in Explorer does: "opened", or "missing" when no file is there. A URI outside both is refused.
   */
  open(uri: string): Promise<"opened" | "missing">;
  /** Shows the files (their `file://` URIs) selected in Explorer: the desktop's share sheet. Outside the folder: refused. */
  reveal(uris: readonly string[]): Promise<number>;
}

/**
 * Where the documents are. "lost": the folder can't be reached (a drive unplugged, the folder renamed or deleted), until it is back or the
 * student picks one. `picks` counts their choices: the same path picked again may be another drive.
 */
export interface DesktopFolderState {
  folder: string;
  /** False: the folder in Windows' Documents, where they start. */
  chosen: boolean;
  picks: number;
  status: "ready" | "moving" | "lost";
}

/**
 * How a pick ended: "picked" once everything is in the new folder; "same" and "cancelled" changed nothing; "refused" is a place the
 * documents can't go (the app's own folders, the folder in itself); "full", "cloud" (a file Windows has only in the cloud
 * couldn't be fetched) and "failed" left everything where it was.
 */
export type DesktopFolderPick = "picked" | "same" | "cancelled" | "refused" | "full" | "cloud" | "failed";

/** The student's folder as a choice (`apps/desktop/src/main/files/home.ts`). The page never names a path: Windows' folder dialog does. */
export interface DesktopFolder {
  state(): Promise<DesktopFolderState>;
  /** Opens Windows' folder dialog and moves the documents; resolves when they are there. */
  pick(): Promise<DesktopFolderPick>;
  /** Runs `listener` with the new state when a move starts, when the folder changes and when it ends. Returns the unsubscribe. */
  onChange(listener: (state: DesktopFolderState) => void): () => void;
}

/**
 * Our sync relay (docs/relay.md), run by the main process: it holds the space key S and the device token T in its own secrets,
 * seals and opens every file and sends every request, so neither ever crosses to the renderer; the renderer's sync
 * (`desktopRelay.ts`) sends and gets the files' plain text. The calls are `SyncBackend`'s, each bounded by the relay's time
 * limits, and the setup steps' (`RelayKeeper`, through `desktopRelayKeeper.ts`), which answer outcomes, the device list and a
 * code only to `issueCode`. The main process asks for a sync (`onSyncRequest`) when the student comes back to the PC or to the window, and before
 * the window closes for the writes that wait (`onQuitting`), which it gives at most 5 s together with the uploads in flight.
 */
export interface DesktopRelay {
  availability(): Promise<SyncAvailability>;
  list(since: number | null): Promise<SyncList>;
  read(file: SyncFile, timeoutMs: number): Promise<SyncRead>;
  write(device: string, name: string, text: string): Promise<SyncWrite>;
  full(device: string): Promise<boolean>;
  cleanUp(): Promise<void>;
  /**
   * Joins the space of the code another device shows (`RelayKeeper.join`); `consent` is the version of the consent the student
   * agreed to, which the main process takes only when it is the app's (`RELAY_CONSENT_VERSION`).
   */
  join(code: string, label: string, switchedOn: boolean, consent: number): Promise<JoinOutcome>;
  /** Starts a space through `open` (`RelayKeeper.create`), `consent` as for `join`. */
  create(label: string, switchedOn: boolean, consent: number): Promise<CreateOutcome>;
  issueCode(label: string): Promise<CodeOutcome>;
  members(since: number | null): Promise<MembersOutcome>;
  remove(slot: string): Promise<RemoveOutcome>;
  leave(): Promise<void>;
  deletionsWaiting(): Promise<boolean>;
  deleteSpace(): Promise<RelayOutcome>;
  /** Opens or closes the live line (`SyncBackend.live`), which the main process holds, as its credential. */
  live(on: boolean): Promise<void>;
  /** Hears the live line's state. Returns the unsubscribe. */
  onLive(listener: (state: LiveState) => void): () => void;
  /** Returns the unsubscribe. */
  onSyncRequest(listener: () => void): () => void;
  /** `flush` sends what waits; the main process closes the window when it ends, or after 5 s. Returns the unsubscribe. */
  onQuitting(flush: () => Promise<void>): () => void;
}

/** A notification as Windows shows it, and the page of the app a click on it opens. */
export interface DesktopNotification {
  title: string;
  body: string;
  /** `/termine/…`: a path of the app, never another address. */
  route: string;
}

export interface DesktopReminder extends DesktopNotification {
  id: string;
  /** Instant (ms). */
  at: number;
}

/**
 * The student's reminders (`apps/desktop/src/main/notifier.ts`): the main process keeps the plan and shows each one when it is due
 * while the app runs, and what it missed in the last 24 hours at the next start.
 */
export interface DesktopNotifications {
  /** The whole plan instead of the one before; empty while the student's switch is off. */
  replace(plan: readonly DesktopReminder[]): Promise<void>;
  /** Shows one right away. */
  present(notification: DesktopNotification): Promise<void>;
  /** The route of the notification the student clicked or of the link that opened the app, once; null when none waits. */
  takeOpened(): Promise<string | null>;
  /** Runs `listener` when one waits (`takeOpened`). Returns the unsubscribe. */
  onOpened(listener: () => void): () => void;
}

/** Darstellung for the window: Windows' own appearance ("system"), or Hell or Dunkel whatever Windows uses. */
export const DESKTOP_APPEARANCES = ["system", "light", "dark"] as const;
export type DesktopAppearance = (typeof DESKTOP_APPEARANCES)[number];

/** The window itself. */
export interface DesktopWindow {
  /**
   * Sets the window's appearance (Electron's `nativeTheme.themeSource`), which the page's `prefers-color-scheme` and with it
   * react-native-web's `useColorScheme` follow, as iOS's windows follow `Appearance.setColorScheme`.
   */
  setAppearance(appearance: DesktopAppearance): Promise<void>;
  /**
   * The window's size, which Strg + Plus, Strg + Minus and Strg + 0 change too (`apps/desktop/src/main/zoom.ts`): a step up or
   * down, back to 100 %, or "get" for the size alone. Returns the size after it.
   */
  zoom(change: DesktopZoomRequest): Promise<DesktopZoom>;
}

/** The window's size: whole percent, and whether a step down or up is left (80 % to 200 %). */
export interface DesktopZoom {
  percent: number;
  smaller: boolean;
  larger: boolean;
}

/** A step of the window's size: bigger, smaller, or back to 100 %. */
export const DESKTOP_ZOOM_CHANGES = ["in", "out", "reset"] as const;
export type DesktopZoomChange = (typeof DESKTOP_ZOOM_CHANGES)[number];

/** A zoom step or reading the current size ("get"). */
export const DESKTOP_ZOOM_REQUESTS = [...DESKTOP_ZOOM_CHANGES, "get"] as const;
export type DesktopZoomRequest = (typeof DESKTOP_ZOOM_REQUESTS)[number];

/** One request to the student's own server as the page asks for it (`MirrorFetch`). */
export interface DesktopMirrorRequest {
  method: "HEAD" | "GET" | "PUT" | "DELETE" | "MKCOL";
  /** The whole address; the main process sends only below `studium-autopilot/` of one the student confirmed, and only the app's paths. */
  url: string;
  headers: Readonly<Record<string, string>>;
  body?: Uint8Array | string;
}

/**
 * The copy on the student's own server, sent by the main process (`mirror/mirrorHttp.ts` holds the rules for all platforms). The page
 * can't choose where the documents go: a new address counts only once the student agreed in the main process's window. The stored
 * password never crosses: the page's login carries the placeholder, which the main process replaces.
 */
export interface DesktopMirror {
  /** Asks the student about a new address; true at once for one they confirmed before. */
  confirm(address: string): Promise<boolean>;
  /** The server's answer, or null when none came or nothing was sent. `id` names the request for `abort`, chosen by the page. */
  send(id: number, request: DesktopMirrorRequest): Promise<{ status: number; body: string; size?: number } | null>;
  abort(id: number): Promise<void>;
}

export interface DesktopBridge {
  readonly version: 1;
  /** The app's own version ("1.0.11"), as the phones know theirs. */
  readonly appVersion: string;
  /** The student's folder in Explorer as the page loads, for `file://` URIs; `Documents/…` paths land here. It can move (`folder`). */
  readonly documentsFolder: string;
  /** The folder of `DESKTOP_ATTACHMENTS` on disk, for the `file://` URIs of opened mail attachments. */
  readonly attachmentsFolder: string;
  readonly uni: DesktopUni;
  readonly central: DesktopCentral;
  readonly suggestions: DesktopSuggestions;
  readonly connector: DesktopConnector;
  readonly mirror: DesktopMirror;
  readonly db: DesktopDb;
  readonly secrets: DesktopSecrets;
  readonly files: DesktopFiles;
  readonly folder: DesktopFolder;
  readonly mail: DesktopMail;
  readonly relay: DesktopRelay;
  readonly notifications: DesktopNotifications;
  readonly window: DesktopWindow;
}

/** The bridge when the page runs inside the Windows app, else null (the web harness, a browser). */
export function desktopBridge(): DesktopBridge | null {
  const candidate = (globalThis as unknown as Record<string, unknown>)[DESKTOP_BRIDGE_NAME];
  return candidate && typeof candidate === "object" && (candidate as { version?: unknown }).version === 1
    ? (candidate as DesktopBridge)
    : null;
}
