/**
 * Downloads one document. The body goes to a temporary file; only after its size matches what the transport wrote and its
 * SHA-256 is known does it move into place. A file the student edited (its size no longer matches) is never replaced: the new
 * version gets a free name next to it. A new version is compared page by page with the version the student acknowledged; its
 * page keys are read from the old file right before it is replaced, so only documents that change cost a PDF text pass.
 *
 * With `local`, what comes before and after the transfer (the row, the folders, the move into place) waits its turn, so downloads
 * at once never pick the same free name or move files under each other; only the transfer and a failure's cleanup of its own row
 * and temporary file run outside it. A sync never lists while it
 * downloads (`crawlOrder.ts`), so the row a download started from is still the row when it is placed.
 */
import type { Clock } from "@studium-autopilot/core";
import { LIMITS } from "../config";
import { isUniError, noAnswerOf, type NoAnswer } from "../errors";
import type { RunQueue } from "../alma/session";
import type { Urgency } from "../http/throttle";
import type { AbortSignalLike } from "../http/transport";
import type { DownloadOutcome, IliasClient } from "../ilias/client";
import type { ContainerItem } from "../ilias/items";
import type { LoginAttempt } from "../login/attempt";
import { again, type AgainDeps } from "./again";
import { once, type Transfers } from "./transfers";
import { joinPath, parentPath, TEMP_DIR, tempPathOf, type PageTexts } from "./fileSystem";
import {
  documentFileName,
  downloadExtension,
  extensionOf,
  nameKey,
  newVersionName,
  uniqueName,
  type NamingCatalog,
} from "./names";
import { changedPageRanges, changedPages, pageKeys } from "./pageDiff";
import { freeName, type RelocateDeps } from "./relocate";
import { downloadRetryDelay } from "./schedule";
import { holdsContent, isSyncedFile } from "./syncedFile";
import { documentPath, patchDocument, setDocument, takenNames } from "./tree";
import type { DocumentRow, DocumentStateRow, DownloadProblem, NewVersion } from "./types";

/** Files up to this size download on their own; larger ones wait for a tap. ILIAS counts sizes in steps of 1000. */
export const AUTO_DOWNLOAD_MAX_BYTES = 50_000_000;
export const TAP_DOWNLOAD_MAX_BYTES = 2_000_000_000;
/** A download older than this was cut off by a crash or a killed background task. */
export const DOWNLOAD_LEASE_MS = LIMITS.fileTimeoutMs + 60_000;

export interface DownloadDeps extends RelocateDeps {
  client: IliasClient;
  pageTexts: PageTexts;
  clock: Clock;
  signal: AbortSignalLike | null;
  /** The student's catalog, for a name that follows the download's extension (`documentFileName`). */
  catalog: NamingCatalog;
  /** Runs the steps that touch the tree, the files and the store one at a time with the rest of a sync; without it they just run. */
  local?: RunQueue;
  /** Downloads at once in one run: see `DownloadHalt`. */
  halt?: DownloadHalt;
  /** Tries a broken connection again (`again.ts`); without it the download fails at the first one. */
  again?: AgainDeps;
  /** The app's running downloads (`Transfers`); without it a second one of the same document answers "busy". */
  transfers?: Transfers;
}

/**
 * A run's stop, shared by the downloads it runs at once. A transfer that stops the run (no login, a 429/5xx, no network) says so
 * the moment it ends, before its own cleanup, so no other download starts after it; and a download whose turn comes after that
 * starts no transfer.
 */
export interface DownloadHalt {
  note(stop: RunStop): void;
  stopped(): RunStop | null;
}

/** Reasons that end a whole run, not just this file. */
export type RunStop =
  | { reason: "unavailable"; status: number; retryAfterSeconds: number | null }
  | { reason: "login"; attempt: LoginAttempt | null }
  | { reason: NoAnswer }
  | { reason: "aborted" };

export type DownloadResult =
  /** `newVersion`: set when this download found a new version of what the student acknowledged. */
  | { kind: "downloaded"; first: boolean; newVersion: NewVersion | null }
  | { kind: "unchanged" }
  | { kind: "busy" }
  | { kind: "oversize" }
  | { kind: "failed"; problem: DownloadProblem }
  | { kind: "stopped"; stop: RunStop };

function itemOf(document: DocumentRow): ContainerItem {
  return {
    id: document.id,
    refId: /^\d+$/.test(document.id) ? document.id : null,
    type: document.type,
    kind: document.type === "mob" ? "video" : "file",
    title: document.title,
    url: document.url,
    description: "",
    properties: [],
    extension: document.extension,
    size: document.size,
    modified: null,
    version: null,
    blockTitle: "",
    parentSessionRefId: null,
    session: null,
    member: null,
  };
}

function outcomeFailure(outcome: Exclude<DownloadOutcome, { kind: "ok" }>): DownloadResult {
  switch (outcome.kind) {
    case "unavailable":
      return {
        kind: "stopped",
        stop: { reason: "unavailable", status: outcome.status, retryAfterSeconds: outcome.retryAfterSeconds },
      };
    case "login-failed":
      return { kind: "stopped", stop: { reason: "login", attempt: outcome.attempt } };
    case "not-a-file":
      return { kind: "failed", problem: "not-a-file" };
    default:
      return { kind: "failed", problem: outcome.kind };
  }
}

function thrownFailure(error: unknown): DownloadResult {
  if (!isUniError(error)) return { kind: "failed", problem: "file-system" };
  if (error.kind === "too-large") return { kind: "oversize" };
  if (error.kind === "aborted") return { kind: "stopped", stop: { reason: "aborted" } };
  const noAnswer = noAnswerOf(error);
  if (noAnswer) return { kind: "stopped", stop: { reason: noAnswer } };
  return { kind: "failed", problem: error.kind === "blocked-host" ? "not-a-file" : "network" };
}

async function keysOf(deps: DownloadDeps, path: string, extension: string | null): Promise<number[] | null> {
  if (extension !== "pdf") return null;
  try {
    const texts = await deps.pageTexts(path);
    return texts === "unavailable" ? null : pageKeys(texts);
  } catch {
    return null;
  }
}

/**
 * The comparison with the version the student acknowledged. `newVersion` is what the state row should say afterwards, `produced`
 * is set only when this download found a new version.
 */
async function compareVersions(
  deps: DownloadDeps,
  current: DocumentRow,
  state: DocumentStateRow | null,
  temp: string,
  sha: string,
  extension: string | null,
): Promise<{ newVersion: NewVersion | null; produced: NewVersion | null; keys: number[] | null }> {
  // Never seen, or marked seen before any download: no version to compare with, the document simply stays new or seen.
  if (!state?.seenSha) return { newVersion: state?.newVersion ?? null, produced: null, keys: null };
  // Back to the acknowledged version.
  if (state.seenSha === sha) return { newVersion: null, produced: null, keys: null };
  const now = deps.clock.now();
  let baseline = await deps.store.pageKeys(current.id, state.seenSha);
  if (!baseline && current.sha256 === state.seenSha) {
    const oldPath = documentPath(deps.tree, current.id);
    baseline = oldPath ? await keysOf(deps, oldPath, current.extension) : null;
    if (baseline) await deps.store.putPageKeys({ documentId: current.id, sha256: state.seenSha, pages: baseline });
  }
  const keys = await keysOf(deps, temp, extension);
  const diff = baseline && keys ? changedPages(baseline, keys) : null;
  const produced: NewVersion = {
    changedPages: diff ? changedPageRanges(diff.changed) : "unknown",
    removedPages: diff?.removed ?? 0,
    previousSha: state.seenSha,
    at: now,
  };
  return { newVersion: produced, produced, keys };
}

/**
 * Where the new file goes: its name follows the download's extension, and nothing the student owns is overwritten. `held`: a file
 * the sync takes over holds these bytes already, so it stays as it is and keeps its modification time for other apps, and gets
 * only the platform's handling of a download (`adopt`).
 */
async function targetFor(
  deps: DownloadDeps,
  current: DocumentRow,
  download: { sha: string; bytes: number },
  extension: string | null,
  hadFile: boolean,
) {
  const path = documentPath(deps.tree, current.id);
  if (path === null) throw new Error("download: broken folder chain");
  const dir = parentPath(path);
  const taken = takenNames(deps.tree, current.parentId, current.id);
  let name = current.name;
  if (extension && extensionOf(name) !== extension) {
    const moduleCode = deps.tree.courses.get(current.courseId)?.moduleCode ?? null;
    name = uniqueName(documentFileName(moduleCode, current.title, extension, current.id, deps.catalog), taken);
  }
  let replaced: string | null = null;
  let held = false;
  if (hadFile && (await deps.fs.exists(path))) {
    // Already the new version: another device sharing the iCloud Drive folder replaced it first. Then it stays as that device
    // wrote it, unless the name changes with the extension.
    const synced = await isSyncedFile(deps.fs, path, current);
    const ours = synced || (await holdsContent(deps.fs, path, download.bytes, download.sha));
    if (ours && !synced && name === current.name) held = true;
    if (!ours) {
      // Changed in another app (annotations): the student's file stays where it is and leaves the sync's care; the new version
      // goes next to it.
      name = await freeName(deps.fs, dir, newVersionName(name), new Set([...taken, nameKey(current.name)]));
    } else if (name !== current.name) {
      replaced = path;
    }
  }
  const target = joinPath(dir, name);
  if ((target !== path || !hadFile) && (await deps.fs.exists(target))) {
    // Something is there already. Without a previous file it may be this very download: left by a crash right after the move,
    // or put there by another device. Or the student changed it, and this download is the new version an earlier database put
    // beside it (a reinstall, or another device on the same folder): that file is taken over, never a second copy made.
    const ours = !hadFile && (await holdsContent(deps.fs, target, download.bytes, download.sha));
    const beside = newVersionName(name);
    const besideOurs =
      !ours &&
      !hadFile &&
      !taken.has(nameKey(beside)) &&
      (await holdsContent(deps.fs, joinPath(dir, beside), download.bytes, download.sha));
    if (besideOurs) name = beside;
    else if (!ours) name = await freeName(deps.fs, dir, name, new Set([...taken, nameKey(name)]));
    held = ours || besideOurs;
  }
  return { name, dir, replaced, held };
}

/** Back to how the row was before the download (`started`), counting a failure; the temporary file goes. */
async function failed(
  deps: DownloadDeps,
  started: DocumentRow,
  at: number,
  result: DownloadResult,
): Promise<DownloadResult> {
  await deps.fs.remove(tempPathOf(started.id)).catch(() => undefined);
  const patch: Partial<DocumentRow> = { file: started.sha256 !== null ? "local" : "remote", downloadStartedAt: null };
  if (result.kind === "oversize") patch.oversize = true;
  if (result.kind === "failed") {
    const failures = started.failures + 1;
    Object.assign(patch, { failures, retryAt: at + downloadRetryDelay(failures) });
  }
  await patchDocument(deps.store, deps.tree, started.id, patch);
  return result;
}

type Begun = { kind: "started"; started: DocumentRow } | { kind: "done"; result: DownloadResult };

/** Takes the document for this download (its lease) and clears the temporary file. */
async function begin(deps: DownloadDeps, id: string, now: number): Promise<Begun> {
  const started = (await deps.store.document(id)) ?? deps.tree.documents.get(id);
  if (!started) return { kind: "done", result: { kind: "failed", problem: "not-found" } };
  setDocument(deps.tree, started);
  if (started.file === "downloading" && now - (started.downloadStartedAt ?? 0) < DOWNLOAD_LEASE_MS)
    return { kind: "done", result: { kind: "busy" } };
  await patchDocument(deps.store, deps.tree, id, { file: "downloading", downloadStartedAt: now });
  try {
    await deps.fs.mkdir(TEMP_DIR);
    await deps.fs.remove(tempPathOf(id));
  } catch (error) {
    return { kind: "done", result: await failed(deps, started, now, thrownFailure(error)) };
  }
  return { kind: "started", started };
}

/** Downloads `id` with at most `maxBytes`; on any failure the temporary file is deleted and the row is as before. */
export function downloadFile(deps: DownloadDeps, id: string, maxBytes: number): Promise<DownloadResult> {
  return once(deps.transfers, id, (urgency) => transfer(deps, id, maxBytes, urgency));
}

async function transfer(
  deps: DownloadDeps,
  id: string,
  maxBytes: number,
  urgency: Urgency | undefined,
): Promise<DownloadResult> {
  const local: RunQueue = deps.local ?? ((work) => work());
  const now = deps.clock.now();
  const begun = await local(async (): Promise<Begun> => {
    const stop = deps.halt?.stopped() ?? null;
    return stop ? { kind: "done", result: { kind: "stopped", stop } } : begin(deps, id, now);
  });
  if (begun.kind === "done") return begun.result;
  const { started } = begun;
  const fail = (result: DownloadResult) => failed(deps, started, now, result);
  // A failure touches only this row and its temporary file, so it doesn't wait for `local`: a stop holds the next start at once.
  const endWith = (result: DownloadResult) => {
    if (result.kind === "stopped") deps.halt?.note(result.stop);
    return fail(result);
  };
  // Asked again: a stop can come while the lease and the temporary file are set up.
  const stop = deps.halt?.stopped() ?? null;
  if (stop) return fail({ kind: "stopped", stop });
  let outcome: DownloadOutcome;
  try {
    const target = { destination: tempPathOf(id), maxBytes, signal: deps.signal, urgency };
    const download = () => deps.client.download(itemOf(started), target);
    outcome = await (deps.again ? again(deps.again, download) : download());
  } catch (error) {
    return endWith(thrownFailure(error));
  }
  if (outcome.kind !== "ok") return endWith(outcomeFailure(outcome));
  const file = outcome;
  return local(() => place(deps, started, file, fail));
}

/** The downloaded file into place; `current` is the row the download started from. */
async function place(
  deps: DownloadDeps,
  current: DocumentRow,
  outcome: Extract<DownloadOutcome, { kind: "ok" }>,
  fail: (result: DownloadResult) => Promise<DownloadResult>,
): Promise<DownloadResult> {
  const now = deps.clock.now();
  const id = current.id;
  const temp = tempPathOf(id);
  const hadFile = current.sha256 !== null;
  try {
    const bytes = await deps.fs.size(temp);
    if (bytes === null || bytes !== outcome.bytes) return fail({ kind: "failed", problem: "incomplete" });
    const sha = outcome.sha256 ?? (await deps.fs.hashFile(temp));
    const settled = { downloadStartedAt: null, fileListing: current.listing, oversize: false, failures: 0, retryAt: 0 };
    if (hadFile && sha === current.sha256) {
      await deps.fs.remove(temp);
      await patchDocument(deps.store, deps.tree, id, { ...settled, file: "local" });
      return { kind: "unchanged" };
    }
    const extension = downloadExtension(outcome.fileName, current.extension, outcome.contentType);
    const state = await deps.store.state(id);
    const versions = await compareVersions(deps, current, state, temp, sha, extension);
    const { name, dir, replaced, held } = await targetFor(deps, current, { sha, bytes }, extension, hadFile);
    if (held) {
      await deps.fs.adopt(joinPath(dir, name));
      await deps.fs.remove(temp);
    } else {
      await deps.fs.mkdir(dir);
      await deps.fs.move(temp, joinPath(dir, name));
    }
    if (replaced) await deps.fs.remove(replaced);
    const fileModifiedAt = await deps.fs.modifiedAt(joinPath(dir, name));
    await patchDocument(deps.store, deps.tree, id, {
      ...settled,
      file: "local",
      sha256: sha,
      bytes,
      fileModifiedAt,
      extension,
      name,
      downloadedAt: now,
      deletedAt: null,
    });
    if (state && versions.newVersion !== state.newVersion)
      await deps.store.putState({ ...state, newVersion: versions.newVersion, updatedAt: now }, state);
    if (versions.keys) await deps.store.putPageKeys({ documentId: id, sha256: sha, pages: versions.keys });
    await deps.store.deletePageKeys(id, [sha, ...(state?.seenSha ? [state.seenSha] : [])]);
    return { kind: "downloaded", first: !hadFile, newVersion: versions.produced };
  } catch {
    return fail({ kind: "failed", problem: "file-system" });
  }
}
