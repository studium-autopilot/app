/**
 * The main process's side of the bridge: one handler per channel (`channels.ts`), each answering only the app's own page
 * (`app://studium`), each validating its arguments against its Valibot schema (`ipcSchemas.ts`) before anything else runs. Uni
 * requests end as data (`Wired`), so the renderer throws the same `UniError` the phone would; other failures reject the call.
 */
import type { IpcMain, IpcMainEvent, IpcMainInvokeEvent } from "electron";
import type { HttpBytes } from "@studium-autopilot/core";
import { isUniError } from "@studium-autopilot/uni";
import type {
  DesktopAppearance,
  DesktopConnector,
  DesktopFolder,
  DesktopZoom,
  DesktopZoomChange,
  Wired,
} from "@studium-autopilot/bridge";
import { CHANNELS, type DesktopInfo, type InvokeChannel } from "../channels";
import type { MainFiles } from "./files/documents";
import { parseIpcArgs, type IpcArgs, type IpcResult } from "./ipcSchemas";
import type { MailGate } from "./mail/gate";
import type { MainNotifier } from "./notifier";
import type { OwnServer } from "./ownServer";
import type { MainRelay } from "./relay/mainRelay";
import type { Databases } from "./store/database";
import type { Vault } from "./store/secrets";
import type { Toasts } from "./toasts";
import { wireError, type UniGate } from "./uni/gate";
import { isAppUrl } from "./window";

export interface IpcDeps {
  /** Read anew at every load of the page: the student's folder can have moved. */
  info(): DesktopInfo;
  gate: UniGate;
  /** The central data's GET (`central.ts`): only the URLs `fetchCentralData` builds, refused as `blocked-host` otherwise. */
  central(url: string): Promise<HttpBytes>;
  /** "Fehlt etwas?" (`suggestion.ts`): to the receiver's one address. */
  suggest(json: string): Promise<number | null>;
  /** The AI connector (`connectorHttp.ts`): to its one address. */
  connector: DesktopConnector["send"];
  /** The copy on the student's own server (`ownServer.ts`): only to an address they confirmed. */
  ownServer: OwnServer;
  databases: Databases;
  secrets: Vault;
  files: MainFiles;
  mail: MailGate;
  openDocument(uri: string): Promise<"opened" | "missing">;
  revealDocuments(uris: readonly string[]): Promise<number>;
  /** Where the documents are (`files/home.ts`), and the dialog that moves them. */
  folder: Pick<DesktopFolder, "state" | "pick">;
  /** The sync relay (`relay/mainRelay.ts`): S and T stay there; these channels carry plain sync files and the answers about them. */
  relay: MainRelay;
  /** The page's answer to `relay:quitting` (`relay/quitHold.ts`). */
  relayFlushed(): void;
  /** Darstellung for the window (`nativeTheme.themeSource`). */
  setAppearance(appearance: DesktopAppearance): void;
  reminders: Pick<MainNotifier, "replace">;
  toasts: Pick<Toasts, "show" | "takeOpened">;
  /** Steps the window's size (`zoom.ts`), or only reads it; the size after it. */
  zoom(change: DesktopZoomChange | null): DesktopZoom;
}

const fromApp = (event: IpcMainInvokeEvent | IpcMainEvent): boolean => isAppUrl(event.senderFrame?.url ?? "");

async function wired<T>(url: string, work: () => Promise<T>): Promise<Wired<T>> {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    return { ok: false, error: wireError(error, url) };
  }
}

/** A mail call's failure as data: the gate throws only `UniError`s for what a connection meets; anything else rejects the call. */
async function wiredMail<T>(work: () => Promise<T>): Promise<Wired<T>> {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    if (!isUniError(error)) throw error;
    return { ok: false, error: { kind: error.kind, host: error.host, status: error.status } };
  }
}

export function registerIpc(ipc: IpcMain, deps: IpcDeps): void {
  const handleWithEvent = <C extends InvokeChannel>(
    channel: C,
    run: (event: IpcMainInvokeEvent, ...args: IpcArgs<C>) => IpcResult<C> | Promise<IpcResult<C>>,
  ) =>
    ipc.handle(channel, async (event, ...rawArgs) => {
      if (!fromApp(event)) throw new Error("not the app's page");
      return run(event, ...parseIpcArgs(channel, rawArgs));
    });
  const handle = <C extends InvokeChannel>(
    channel: C,
    run: (...args: IpcArgs<C>) => IpcResult<C> | Promise<IpcResult<C>>,
  ) => handleWithEvent(channel, (_event, ...args) => run(...args));

  const aborts = new Map<number, AbortController>();
  const mirrorAborts = new Map<number, AbortController>();
  // An id still in flight is refused: a second request under it would take the first one's abort, and its end would drop it.
  const withAbort = async <T>(
    id: number,
    work: (signal: AbortSignal) => Promise<T>,
    aborts: Map<number, AbortController>,
  ): Promise<T> => {
    if (aborts.has(id)) throw new TypeError("bad id: in use");
    const controller = new AbortController();
    aborts.set(id, controller);
    try {
      return await work(controller.signal);
    } finally {
      if (aborts.get(id) === controller) aborts.delete(id);
    }
  };

  ipc.on(CHANNELS.info, (event) => {
    event.returnValue = fromApp(event) ? deps.info() : null;
  });

  /** Tells the page that asked that the university's answer to request `id` is arriving: its id alone, nothing of the answer. */
  const answered = (event: IpcMainInvokeEvent, id: number) => () => {
    if (!event.sender.isDestroyed()) event.sender.send(CHANNELS.uniAnswered, id);
  };
  handleWithEvent(CHANNELS.uniText, (event, id, request) =>
    withAbort(id, (signal) => wired(request.url, () => deps.gate.text(request, signal, answered(event, id))), aborts),
  );
  handleWithEvent(CHANNELS.uniDownload, (event, id, request) =>
    withAbort(
      id,
      (signal) => wired(request.url, () => deps.gate.download(request, signal, answered(event, id))),
      aborts,
    ),
  );
  handle(CHANNELS.uniAbort, (id) => {
    aborts.get(id)?.abort();
  });
  handle(CHANNELS.uniClearCookies, (hosts) => deps.gate.clearCookies(hosts));
  handle(CHANNELS.centralGet, (url) => wired(url, () => deps.central(url)));
  handle(CHANNELS.suggestionSend, (json) => deps.suggest(json));
  handle(CHANNELS.connectorSend, (request) => deps.connector(request));
  handle(CHANNELS.mirrorConfirm, (address) => deps.ownServer.confirm(address));
  handle(CHANNELS.mirrorSend, (id, request) =>
    withAbort(id, (signal) => deps.ownServer.send(request, signal), mirrorAborts),
  );
  handle(CHANNELS.mirrorAbort, (id) => mirrorAborts.get(id)?.abort());

  const db = deps.databases;
  handle(CHANNELS.dbOpen, (name) => db.open(name));
  handle(CHANNELS.dbExec, (h, sql) => db.exec(h, sql));
  handle(CHANNELS.dbRun, (h, sql, params) => db.run(h, sql, params));
  handle(CHANNELS.dbAll, (h, sql, params) => db.all(h, sql, params));
  handle(CHANNELS.dbGet, (h, sql, params) => db.get(h, sql, params));
  handle(CHANNELS.dbClose, (h) => db.close(h));

  handle(CHANNELS.secretGet, (key) => deps.secrets.get(key));
  handle(CHANNELS.secretSet, (key, value) => deps.secrets.set(key, value));
  handle(CHANNELS.secretDelete, (key) => deps.secrets.delete(key));

  const files = deps.files;
  handle(CHANNELS.fileExists, (p) => files.exists(p));
  handle(CHANNELS.fileList, (p) => files.list(p));
  handle(CHANNELS.fileMkdir, (p) => files.mkdir(p));
  handle(CHANNELS.fileMove, (from, to) => files.move(from, to));
  handle(CHANNELS.fileAdopt, (p) => files.adopt(p));
  handle(CHANNELS.fileRemove, (p) => files.remove(p));
  handle(CHANNELS.fileSize, (p) => files.size(p));
  handle(CHANNELS.fileModifiedAt, (p) => files.modifiedAt(p));
  handle(CHANNELS.fileHash, (p) => files.hashFile(p));
  handle(CHANNELS.fileRemoveEmptyDirectory, (p) => files.removeEmptyDirectory(p));
  handle(CHANNELS.fileStat, (p) => files.stat(p));
  handle(CHANNELS.fileReadBytes, (p) => files.readBytes(p));
  handle(CHANNELS.fileWriteBytes, (p, bytes) => files.writeBytes(p, bytes));
  handle(CHANNELS.fileEnsureLocal, (p) => files.ensureLocal(p));
  handle(CHANNELS.filePageTexts, (p) => files.pageTexts(p));
  handle(CHANNELS.fileRemoveTree, (p) => files.removeTree(p));
  handle(CHANNELS.fileOpenWriter, (p) => files.openWriter(p));
  handle(CHANNELS.fileWriteChunk, (w, bytes) => files.writeChunk(w, bytes));
  handle(CHANNELS.fileCloseWriter, (w) => files.closeWriter(w));
  handle(CHANNELS.fileOpen, (uri) => deps.openDocument(uri));
  handle(CHANNELS.fileReveal, (uris) => deps.revealDocuments(uris));
  handle(CHANNELS.folderState, () => deps.folder.state());
  handle(CHANNELS.folderPick, () => deps.folder.pick());

  const mail = deps.mail;
  handle(CHANNELS.mailOpen, (server) => wiredMail(() => mail.open(server)));
  handle(CHANNELS.mailWrite, (id, bytes) => wiredMail(async () => (await mail.write(id, bytes), null)));
  handle(CHANNELS.mailRead, (id, timeoutMs) => wiredMail(() => mail.read(id, timeoutMs)));
  handle(CHANNELS.mailStartTls, (id) => wiredMail(async () => (await mail.startTls(id), null)));
  handle(CHANNELS.mailClose, (id) => mail.close(id));

  handle(CHANNELS.windowAppearance, (appearance) => deps.setAppearance(appearance));
  handle(CHANNELS.windowZoom, (change) => deps.zoom(change === "get" ? null : change));

  handle(CHANNELS.notificationsReplace, (plan) => deps.reminders.replace(plan));
  handle(CHANNELS.notificationsPresent, (notification) => deps.toasts.show(notification));
  handle(CHANNELS.notificationsTakeOpened, () => deps.toasts.takeOpened());

  const relay = deps.relay;
  handle(CHANNELS.relayAvailability, () => relay.availability());
  handle(CHANNELS.relayList, (since) => relay.list(since));
  handle(CHANNELS.relayRead, (file, wait) => relay.read(file, wait));
  handle(CHANNELS.relayWrite, (device, name, text) => relay.write(device, name, text));
  handle(CHANNELS.relayFull, (device) => relay.full(device));
  handle(CHANNELS.relayCleanUp, () => relay.cleanUp());
  handle(CHANNELS.relayLive, (on) => relay.live(on));
  // Consent is checked by `IPC_ARG_SCHEMAS` before this runs, so a join/create the student didn't agree to sends nothing.
  handle(CHANNELS.relayJoin, (code, label, switchedOn, _consent) => relay.keeper.join(code, label, switchedOn));
  handle(CHANNELS.relayCreate, (label, switchedOn, _consent) => relay.keeper.create(label, switchedOn));
  handle(CHANNELS.relayIssueCode, (label) => relay.keeper.issueCode(label));
  handle(CHANNELS.relayMembers, (since) => relay.keeper.members(since));
  handle(CHANNELS.relayRemove, (slot) => relay.keeper.remove(slot));
  handle(CHANNELS.relayLeave, () => relay.keeper.leave());
  handle(CHANNELS.relayDeletionsWaiting, () => relay.keeper.deletionsWaiting());
  handle(CHANNELS.relayDeleteSpace, () => relay.keeper.deleteSpace());
  handle(CHANNELS.relayFlushed, () => deps.relayFlushed());
}
