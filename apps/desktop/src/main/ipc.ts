/**
 * The main process's side of the bridge: one handler per channel (`channels.ts`), each answering only the app's own page
 * (`app://studium`), each checking its arguments (`wire.ts`) before anything else runs. Uni requests end as data (`Wired`), so the
 * renderer throws the same `UniError` the phone would; other failures reject the call.
 */
import type { IpcMain, IpcMainEvent, IpcMainInvokeEvent } from "electron";
import type { HttpBytes } from "@studium-autopilot/core";
import { MAX_TEXT_BYTES } from "@studium-autopilot/relay";
import { isUniError } from "@studium-autopilot/uni";
import type { DesktopAppearance, DesktopDbName, DesktopZoom, DesktopZoomChange, Wired } from "../../../mobile/src/native/desktopBridge";
import { CHANNELS, type DesktopInfo } from "../channels";
import type { MainFiles } from "./files/documents";
import type { MailGate } from "./mail/gate";
import type { MainRelay } from "./relay/mainRelay";
import { isAppUrl } from "./window";
import { sqlParams, type Databases } from "./store/database";
import type { Vault } from "./store/secrets";
import { wireError, type UniGate } from "./uni/gate";
import { checkBoolean, checkBytes, checkConsent, checkDownload, checkId, checkLabel, checkRequest, checkSince, checkString, checkStrings, checkSyncFile, checkWait } from "./wire";

export interface IpcDeps {
  info: DesktopInfo;
  gate: UniGate;
  /** The central data's GET (`central.ts`): only the URLs `fetchCentralData` builds, refused as `blocked-host` otherwise. */
  central(url: string): Promise<HttpBytes>;
  databases: Databases;
  secrets: Vault;
  files: MainFiles;
  mail: MailGate;
  openDocument(uri: string): Promise<"opened" | "missing">;
  revealDocuments(uris: readonly string[]): Promise<number>;
  /** The sync relay (`relay/mainRelay.ts`): S and T stay there; these channels carry plain sync files and the answers about them. */
  relay: MainRelay;
  /** The page's answer to `relay:quitting` (`relay/quitHold.ts`). */
  relayFlushed(): void;
  /** Darstellung for the window (`nativeTheme.themeSource`). */
  setAppearance(appearance: DesktopAppearance): void;
  /** Steps the window's size (`zoom.ts`), or only reads it; the size after it. */
  zoom(change: DesktopZoomChange | null): DesktopZoom;
}

const fromApp = (event: IpcMainInvokeEvent | IpcMainEvent): boolean => isAppUrl(event.senderFrame?.url ?? "");

const DB_NAMES: readonly DesktopDbName[] = ["app", "search"];
const APPEARANCES: readonly DesktopAppearance[] = ["system", "light", "dark"];
const ZOOM_CHANGES: readonly (DesktopZoomChange | "get")[] = ["in", "out", "reset", "get"];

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
  const handle = (channel: string, run: (...args: unknown[]) => unknown) =>
    ipc.handle(channel, (event, ...args) => {
      if (!fromApp(event)) throw new Error("not the app's page");
      return run(...args);
    });
  const aborts = new Map<number, AbortController>();
  // An id still in flight is refused: a second request under it would take the first one's abort, and its end would drop it.
  const withAbort = async <T>(id: number, work: (signal: AbortSignal) => Promise<T>): Promise<T> => {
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
    event.returnValue = fromApp(event) ? deps.info : null;
  });

  /** Tells the page that asked that the university's answer to request `id` is arriving: its id alone, nothing of the answer. */
  const answered = (event: IpcMainInvokeEvent, id: number) => () => {
    if (!event.sender.isDestroyed()) event.sender.send(CHANNELS.uniAnswered, id);
  };
  ipc.handle(CHANNELS.uniText, (event, id, request) => {
    if (!fromApp(event)) throw new Error("not the app's page");
    const [checkedId, checked] = [checkId(id), checkRequest(request)];
    return withAbort(checkedId, (signal) => wired(checked.url, () => deps.gate.text(checked, signal, answered(event, checkedId))));
  });
  ipc.handle(CHANNELS.uniDownload, (event, id, request) => {
    if (!fromApp(event)) throw new Error("not the app's page");
    const [checkedId, checked] = [checkId(id), checkDownload(request)];
    return withAbort(checkedId, (signal) => wired(checked.url, () => deps.gate.download(checked, signal, answered(event, checkedId))));
  });
  handle(CHANNELS.uniAbort, (id) => aborts.get(checkId(id))?.abort());
  handle(CHANNELS.uniClearCookies, (hosts) => deps.gate.clearCookies(checkStrings(hosts, "hosts")));
  handle(CHANNELS.centralGet, (url) => {
    const checked = checkString(url, "url", 1024);
    return wired(checked, () => deps.central(checked));
  });

  const db = deps.databases;
  handle(CHANNELS.dbOpen, (name) => {
    if (!DB_NAMES.includes(name as DesktopDbName)) throw new TypeError("bad database");
    return db.open(name as DesktopDbName);
  });
  handle(CHANNELS.dbExec, (h, sql) => db.exec(checkId(h), checkString(sql, "sql")));
  handle(CHANNELS.dbRun, (h, sql, params) => db.run(checkId(h), checkString(sql, "sql"), sqlParams(params)));
  handle(CHANNELS.dbAll, (h, sql, params) => db.all(checkId(h), checkString(sql, "sql"), sqlParams(params)));
  handle(CHANNELS.dbGet, (h, sql, params) => db.get(checkId(h), checkString(sql, "sql"), sqlParams(params)));
  handle(CHANNELS.dbClose, (h) => db.close(checkId(h)));

  handle(CHANNELS.secretGet, (key) => deps.secrets.get(key as string));
  handle(CHANNELS.secretSet, (key, value) => deps.secrets.set(key as string, checkString(value, "secret", 64 * 1024)));
  handle(CHANNELS.secretDelete, (key) => deps.secrets.delete(key as string));

  const files = deps.files;
  const path = (value: unknown) => checkString(value, "path", 4096);
  handle(CHANNELS.fileExists, (p) => files.exists(path(p)));
  handle(CHANNELS.fileList, (p) => files.list(path(p)));
  handle(CHANNELS.fileMkdir, (p) => files.mkdir(path(p)));
  handle(CHANNELS.fileMove, (from, to) => files.move(path(from), path(to)));
  handle(CHANNELS.fileAdopt, (p) => files.adopt(path(p)));
  handle(CHANNELS.fileRemove, (p) => files.remove(path(p)));
  handle(CHANNELS.fileSize, (p) => files.size(path(p)));
  handle(CHANNELS.fileModifiedAt, (p) => files.modifiedAt(path(p)));
  handle(CHANNELS.fileHash, (p) => files.hashFile(path(p)));
  handle(CHANNELS.fileRemoveEmptyDirectory, (p) => files.removeEmptyDirectory(path(p)));
  handle(CHANNELS.fileStat, (p) => files.stat(path(p)));
  handle(CHANNELS.fileReadBytes, (p) => files.readBytes(path(p)));
  handle(CHANNELS.fileWriteBytes, (p, bytes) => files.writeBytes(path(p), checkBytes(bytes)));
  handle(CHANNELS.fileEnsureLocal, (p) => files.ensureLocal(path(p)));
  handle(CHANNELS.fileRemoveTree, (p) => files.removeTree(path(p)));
  handle(CHANNELS.fileOpenWriter, (p) => files.openWriter(path(p)));
  handle(CHANNELS.fileWriteChunk, (w, bytes) => files.writeChunk(checkId(w), checkBytes(bytes)));
  handle(CHANNELS.fileCloseWriter, (w) => files.closeWriter(checkId(w)));
  handle(CHANNELS.fileOpen, (uri) => deps.openDocument(checkString(uri, "uri", 8192)));
  handle(CHANNELS.fileReveal, (uris) => deps.revealDocuments(checkStrings(uris, "uris")));

  const mail = deps.mail;
  handle(CHANNELS.mailOpen, (server) => wiredMail(() => mail.open(server)));
  handle(CHANNELS.mailWrite, (id, bytes) => {
    const [checkedId, checkedBytes] = [checkId(id), checkBytes(bytes)];
    return wiredMail(async () => (await mail.write(checkedId, checkedBytes), null));
  });
  handle(CHANNELS.mailRead, (id, timeoutMs) => {
    const checkedId = checkId(id);
    if (typeof timeoutMs !== "number" || !Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new TypeError("bad timeout");
    return wiredMail(() => mail.read(checkedId, timeoutMs));
  });
  handle(CHANNELS.mailStartTls, (id) => {
    const checkedId = checkId(id);
    return wiredMail(async () => (await mail.startTls(checkedId), null));
  });
  handle(CHANNELS.mailClose, (id) => mail.close(checkId(id)));

  handle(CHANNELS.windowAppearance, (appearance) => {
    if (!APPEARANCES.includes(appearance as DesktopAppearance)) throw new TypeError("bad appearance");
    deps.setAppearance(appearance as DesktopAppearance);
  });
  handle(CHANNELS.windowZoom, (change) => {
    if (!ZOOM_CHANGES.includes(change as DesktopZoomChange)) throw new TypeError("bad zoom");
    return deps.zoom(change === "get" ? null : (change as DesktopZoomChange));
  });

  const relay = deps.relay;
  handle(CHANNELS.relayAvailability, () => relay.availability());
  handle(CHANNELS.relayList, (since) => relay.list(checkSince(since)));
  handle(CHANNELS.relayRead, (file, wait) => relay.read(checkSyncFile(file), checkWait(wait)));
  handle(CHANNELS.relayWrite, (device, name, text) =>
    relay.write(checkString(device, "device", 64), checkString(name, "name", 64), checkString(text, "text", MAX_TEXT_BYTES)),
  );
  handle(CHANNELS.relayFull, (device) => relay.full(checkString(device, "device", 64)));
  handle(CHANNELS.relayCleanUp, () => relay.cleanUp());
  handle(CHANNELS.relayJoin, (code, label, switchedOn, consent) => {
    // Checked before anything is read or sent: the consent first, so a join the student didn't agree to sends nothing.
    checkConsent(consent);
    return relay.keeper.join(checkString(code, "code", 200), checkLabel(label), checkBoolean(switchedOn, "switch"));
  });
  handle(CHANNELS.relayCreate, (label, switchedOn, consent) => {
    checkConsent(consent);
    return relay.keeper.create(checkLabel(label), checkBoolean(switchedOn, "switch"));
  });
  handle(CHANNELS.relayIssueCode, (label) => relay.keeper.issueCode(checkLabel(label)));
  handle(CHANNELS.relayMembers, (since) => relay.keeper.members(checkSince(since)));
  handle(CHANNELS.relayRemove, (slot) => relay.keeper.remove(checkString(slot, "slot", 64)));
  handle(CHANNELS.relayLeave, () => relay.keeper.leave());
  handle(CHANNELS.relayDeletionsWaiting, () => relay.keeper.deletionsWaiting());
  handle(CHANNELS.relayDeleteSpace, () => relay.keeper.deleteSpace());
  handle(CHANNELS.relayFlushed, () => deps.relayFlushed());
}
