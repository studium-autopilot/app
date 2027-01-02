/**
 * The sandboxed preload: hands the page `window.studiumDesktop` (`DesktopBridge`), one named function per channel and nothing
 * else: no `ipcRenderer`, no generic invoke, no Node. Arguments go through unchanged; the main process checks them against
 * `IPC_ARG_SCHEMAS`, whose inferred types hold this file to the exact channel contract at compile time. The main process's
 * messages to the page (sync now, the window closes, a notification was clicked, a uni request's answer arriving: an id at most) reach only the listeners
 * the page gave, without the event (which names the sender).
 */
import { contextBridge, ipcRenderer } from "electron";
import type { DesktopBridge, DesktopFolderState, LiveState } from "@studium-autopilot/bridge";
import { CHANNELS, type DesktopInfo, type InvokeChannel } from "../channels";
import type { IpcInput, IpcResult } from "../main/ipcSchemas";

const invoke = <C extends InvokeChannel>(channel: C, ...args: IpcInput<C>): Promise<IpcResult<C>> =>
  ipcRenderer.invoke(channel, ...args) as Promise<IpcResult<C>>;

const call =
  <C extends InvokeChannel>(channel: C) =>
  (...args: IpcInput<C>): Promise<IpcResult<C>> =>
    invoke(channel, ...args);

const info = ipcRenderer.sendSync(CHANNELS.info) as DesktopInfo | null;

/** Runs `run` on each message of `channel` from the main process; returns the unsubscribe. */
function listen(channel: string, run: () => void): () => void {
  const listener = () => run();
  ipcRenderer.on(channel, listener);
  return () => void ipcRenderer.removeListener(channel, listener);
}

/** As `listen`, for the one message that carries a value: the live line's state. */
function listenLive(run: (state: LiveState) => void): () => void {
  const listener = (_event: unknown, state: LiveState) =>
    run({ connected: state.connected, others: state.others, left: state.left, leftOn: state.leftOn });
  ipcRenderer.on(CHANNELS.relayLiveState, listener);
  return () => void ipcRenderer.removeListener(CHANNELS.relayLiveState, listener);
}

/** As `listen`, for where the documents are now. */
function listenFolder(run: (state: DesktopFolderState) => void): () => void {
  const listener = (_event: unknown, state: DesktopFolderState) =>
    run({ folder: state.folder, chosen: state.chosen, picks: state.picks, status: state.status });
  ipcRenderer.on(CHANNELS.folderChanged, listener);
  return () => void ipcRenderer.removeListener(CHANNELS.folderChanged, listener);
}

const bridge: DesktopBridge = {
  version: 1,
  appVersion: info?.appVersion ?? "",
  documentsFolder: info?.documentsFolder ?? "",
  attachmentsFolder: info?.attachmentsFolder ?? "",
  uni: {
    text: call(CHANNELS.uniText),
    download: call(CHANNELS.uniDownload),
    abort: call(CHANNELS.uniAbort),
    clearCookies: (hosts) => invoke(CHANNELS.uniClearCookies, [...hosts]),
    onAnswered: (listener) => {
      const answered = (_event: unknown, id: unknown) => {
        if (typeof id === "number" && Number.isSafeInteger(id) && id > 0) listener(id);
      };
      ipcRenderer.on(CHANNELS.uniAnswered, answered);
      return () => void ipcRenderer.removeListener(CHANNELS.uniAnswered, answered);
    },
  },
  central: {
    get: call(CHANNELS.centralGet),
  },
  suggestions: {
    send: call(CHANNELS.suggestionSend),
  },
  connector: {
    send: call(CHANNELS.connectorSend),
  },
  mirror: {
    confirm: call(CHANNELS.mirrorConfirm),
    send: call(CHANNELS.mirrorSend),
    abort: call(CHANNELS.mirrorAbort),
  },
  db: {
    open: call(CHANNELS.dbOpen),
    exec: call(CHANNELS.dbExec),
    run: (handle, sql, params) => invoke(CHANNELS.dbRun, handle, sql, [...params]),
    all: <T>(handle: number, sql: string, params: Parameters<DesktopBridge["db"]["all"]>[2]) =>
      invoke(CHANNELS.dbAll, handle, sql, [...params]) as Promise<T[]>,
    get: <T>(handle: number, sql: string, params: Parameters<DesktopBridge["db"]["get"]>[2]) =>
      invoke(CHANNELS.dbGet, handle, sql, [...params]) as Promise<T | null>,
    close: call(CHANNELS.dbClose),
  },
  secrets: {
    get: call(CHANNELS.secretGet),
    set: call(CHANNELS.secretSet),
    delete: call(CHANNELS.secretDelete),
  },
  files: {
    exists: call(CHANNELS.fileExists),
    list: call(CHANNELS.fileList),
    mkdir: call(CHANNELS.fileMkdir),
    move: call(CHANNELS.fileMove),
    adopt: call(CHANNELS.fileAdopt),
    remove: call(CHANNELS.fileRemove),
    size: call(CHANNELS.fileSize),
    modifiedAt: call(CHANNELS.fileModifiedAt),
    hashFile: call(CHANNELS.fileHash),
    removeEmptyDirectory: call(CHANNELS.fileRemoveEmptyDirectory),
    stat: call(CHANNELS.fileStat),
    readBytes: call(CHANNELS.fileReadBytes),
    writeBytes: call(CHANNELS.fileWriteBytes),
    ensureLocal: call(CHANNELS.fileEnsureLocal),
    pageTexts: call(CHANNELS.filePageTexts),
    removeTree: call(CHANNELS.fileRemoveTree),
    openWriter: call(CHANNELS.fileOpenWriter),
    writeChunk: call(CHANNELS.fileWriteChunk),
    closeWriter: call(CHANNELS.fileCloseWriter),
    open: call(CHANNELS.fileOpen),
    reveal: (uris) => invoke(CHANNELS.fileReveal, [...uris]),
  },
  folder: {
    state: call(CHANNELS.folderState),
    pick: call(CHANNELS.folderPick),
    onChange: listenFolder,
  },
  mail: {
    open: call(CHANNELS.mailOpen),
    write: call(CHANNELS.mailWrite),
    read: call(CHANNELS.mailRead),
    startTls: call(CHANNELS.mailStartTls),
    close: call(CHANNELS.mailClose),
  },
  window: {
    setAppearance: call(CHANNELS.windowAppearance),
    zoom: call(CHANNELS.windowZoom),
  },
  notifications: {
    replace: (plan) => invoke(CHANNELS.notificationsReplace, [...plan]),
    present: call(CHANNELS.notificationsPresent),
    takeOpened: call(CHANNELS.notificationsTakeOpened),
    onOpened: (listener) => listen(CHANNELS.notificationsOpened, listener),
  },
  relay: {
    availability: call(CHANNELS.relayAvailability),
    list: call(CHANNELS.relayList),
    read: (file, timeoutMs) =>
      invoke(CHANNELS.relayRead, { device: file.device, name: file.name, version: file.version }, timeoutMs),
    write: call(CHANNELS.relayWrite),
    full: call(CHANNELS.relayFull),
    cleanUp: call(CHANNELS.relayCleanUp),
    join: call(CHANNELS.relayJoin),
    create: call(CHANNELS.relayCreate),
    issueCode: call(CHANNELS.relayIssueCode),
    members: call(CHANNELS.relayMembers),
    remove: call(CHANNELS.relayRemove),
    leave: call(CHANNELS.relayLeave),
    deletionsWaiting: call(CHANNELS.relayDeletionsWaiting),
    deleteSpace: call(CHANNELS.relayDeleteSpace),
    live: call(CHANNELS.relayLive),
    onLive: listenLive,
    onSyncRequest: (listener) => listen(CHANNELS.relaySyncRequest, listener),
    onQuitting: (flush) =>
      listen(CHANNELS.relayQuitting, () => {
        void Promise.resolve()
          .then(flush)
          .catch(() => undefined)
          .then(() => invoke(CHANNELS.relayFlushed));
      }),
  },
};

// Only on the app's own page (the main process answers `info` there only).
if (info) contextBridge.exposeInMainWorld("studiumDesktop", bridge);
