/**
 * The IPC channels between the preload and the main process: one per call of the bridge (`DesktopBridge` in
 * `@studium-autopilot/bridge`), none that takes a free URL or disk path, and those the main process sends to the page.
 * Both sides import this list.
 */
export const CHANNELS = {
  info: "desktop:info",
  uniText: "uni:text",
  uniDownload: "uni:download",
  uniAbort: "uni:abort",
  uniClearCookies: "uni:clear-cookies",
  centralGet: "central:get",
  suggestionSend: "suggestion:send",
  dbOpen: "db:open",
  dbExec: "db:exec",
  dbRun: "db:run",
  dbAll: "db:all",
  dbGet: "db:get",
  dbClose: "db:close",
  secretGet: "secret:get",
  secretSet: "secret:set",
  secretDelete: "secret:delete",
  fileExists: "file:exists",
  fileList: "file:list",
  fileMkdir: "file:mkdir",
  fileMove: "file:move",
  fileAdopt: "file:adopt",
  fileRemove: "file:remove",
  fileSize: "file:size",
  fileModifiedAt: "file:modified-at",
  fileHash: "file:hash",
  fileRemoveEmptyDirectory: "file:remove-empty-directory",
  fileStat: "file:stat",
  fileReadBytes: "file:read-bytes",
  fileWriteBytes: "file:write-bytes",
  fileEnsureLocal: "file:ensure-local",
  filePageTexts: "file:page-texts",
  fileRemoveTree: "file:remove-tree",
  fileOpenWriter: "file:open-writer",
  fileWriteChunk: "file:write-chunk",
  fileCloseWriter: "file:close-writer",
  fileOpen: "file:open",
  fileReveal: "file:reveal",
  mailOpen: "mail:open",
  mailWrite: "mail:write",
  mailRead: "mail:read",
  mailStartTls: "mail:start-tls",
  mailClose: "mail:close",
  windowAppearance: "window:appearance",
  windowZoom: "window:zoom",
  windowDrawn: "window:drawn",
  networkDataUse: "network:data-use",
  notificationsReplace: "notifications:replace",
  notificationsPresent: "notifications:present",
  notificationsTakeOpened: "notifications:take-opened",
  /** Main process to renderer, without arguments: a notification was clicked (`DesktopNotifications.onOpened`). */
  notificationsOpened: "notifications:opened",
  backgroundKeep: "background:keep",
  backgroundDone: "background:done",
  /** Main process to renderer, without arguments: the student opened the app started without a window (`DesktopBackground.onShown`). */
  backgroundShown: "background:shown",
  /** Main process to renderer, with a uni request's id alone: the university's answer to it is arriving (`DesktopUni.onAnswered`). */
  uniAnswered: "uni:answered",
  // The sync relay (`DesktopRelay`): S and T never cross, so none of these takes or returns them.
  relayAvailability: "relay:availability",
  relayList: "relay:list",
  relayRead: "relay:read",
  relayWrite: "relay:write",
  relayFull: "relay:full",
  relayCleanUp: "relay:clean-up",
  relayLive: "relay:live",
  // The setup steps (`RelayKeeper`): outcomes, the device list and, to `relayIssueCode` alone, a code.
  relayJoin: "relay:join",
  relayCreate: "relay:create",
  relayIssueCode: "relay:issue-code",
  relayMembers: "relay:members",
  relayRemove: "relay:remove",
  relayLeave: "relay:leave",
  relayDeletionsWaiting: "relay:deletions-waiting",
  relayDeleteSpace: "relay:delete-space",
  /** The renderer's answer to `relayQuitting`: what waited is sent. */
  relayFlushed: "relay:flushed",
  /** Main process to renderer: the live line's state (`DesktopRelay.onLive`), a yes or no and two numbers. */
  relayLiveState: "relay:live-state",
  /** Main process to renderer, without arguments: sync now (`DesktopRelay.onSyncRequest`). */
  relaySyncRequest: "relay:sync-request",
  /** Main process to renderer, without arguments: the window closes, send what waits (`DesktopRelay.onQuitting`). */
  relayQuitting: "relay:quitting",
} as const;

/** What the preload learns once, synchronously, before the page runs. */
export interface DesktopInfo {
  appVersion: string;
  documentsFolder: string;
  attachmentsFolder: string;
  remindersWhenClosed: boolean;
  startedInBackground: boolean;
  pageMadeAt: number | null;
}

/** Channels the main process sends to the page (one-way, never invoked). */
export type PushChannel =
  | typeof CHANNELS.uniAnswered
  | typeof CHANNELS.notificationsOpened
  | typeof CHANNELS.backgroundShown
  | typeof CHANNELS.relayLiveState
  | typeof CHANNELS.relaySyncRequest
  | typeof CHANNELS.relayQuitting;

/** The one synchronous channel the preload calls before the page runs. */
export type SyncChannel = typeof CHANNELS.info;

/** Every channel the renderer invokes through `ipcRenderer.invoke` and the main process handles via `ipcMain.handle`. */
export type InvokeChannel = Exclude<(typeof CHANNELS)[keyof typeof CHANNELS], PushChannel | SyncChannel>;

const NON_INVOKE: ReadonlySet<string> = new Set<PushChannel | SyncChannel>([
  CHANNELS.info,
  CHANNELS.uniAnswered,
  CHANNELS.notificationsOpened,
  CHANNELS.backgroundShown,
  CHANNELS.relayLiveState,
  CHANNELS.relaySyncRequest,
  CHANNELS.relayQuitting,
]);

/** Every invoke channel, in declaration order. */
export const INVOKE_CHANNELS: readonly InvokeChannel[] = Object.values(CHANNELS).filter(
  (channel): channel is InvokeChannel => !NON_INVOKE.has(channel),
);
