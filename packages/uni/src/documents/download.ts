/**
 * Downloads one document. The body goes to a temporary file; only after its size matches what the transport wrote and its
 * SHA-256 is known does it move into place. A file the student edited (its size no longer matches) is never replaced: the new
 * version gets a free name next to it. A new version is compared page by page with the version the student acknowledged; its
 * page keys are read from the old file right before it is replaced, so only documents that change cost a PDF text pass.
 *
 * What comes before and after the transfer (the row, the folders, the move into place, a failure's cleanup) waits its turn in
 * `Placing` and works on the tree as it is then: downloads at once never pick the same free name or move files under each other,
 * and a file goes where a sync beside a tap has moved its folder meanwhile.
 */
import type { Clock } from "@studium-autopilot/core";
import { LIMITS } from "../config";
import { isUniError, noAnswerOf, type NoAnswer } from "../errors";
import type { Urgency } from "../http/throttle";
import type { AbortSignalLike } from "../http/transport";
import type { DownloadOutcome, IliasClient } from "../ilias/client";
import type { ContainerItem } from "../ilias/items";
import type { LoginAttempt } from "../login/attempt";
import { again, type AgainDeps } from "./again";
import { once, type Transfers } from "./transfers";
import { joinPath, TEMP_DIR, tempPathOf, type PageTexts } from "./fileSystem";
import { downloadExtension, type NamingCatalog } from "./names";
import { changedPageRanges, changedPages, pageKeys } from "./pageDiff";
import { targetFor } from "./downloadTarget";
import { onTree, type Placing } from "./placing";
import type { RelocateDeps } from "./relocate";
import { downloadRetryDelay } from "./schedule";
import { documentPath, hasFile, patchDocument, setDocument } from "./tree";
import type { DocumentRow, DocumentStateRow, DownloadProblem, NewVersion } from "./types";

/** Files up to this size download on their own; larger ones wait for a tap. ILIAS counts sizes in steps of 1000. */
export const AUTO_DOWNLOAD_MAX_BYTES = 50_000_000;
export const TAP_DOWNLOAD_MAX_BYTES = 2_000_000_000;
/** A download older than this was cut off by a crash or a killed background task. */
export const DOWNLOAD_LEASE_MS = LIMITS.fileTimeoutMs + 60_000;

export interface DownloadDeps extends Omit<RelocateDeps, "tree"> {
  client: IliasClient;
  pageTexts: PageTexts;
  clock: Clock;
  signal: AbortSignalLike | null;
  /** The student's catalog, for a name that follows the download's extension (`documentFileName`). */
  catalog: NamingCatalog;
  placing: Placing;
  /** Downloads at once in one run: see `DownloadHalt`. */
  halt?: DownloadHalt;
  /** Tries a broken connection again (`again.ts`); without it the download fails at the first one. */
  again?: AgainDeps;
  /** The app's running downloads (`Transfers`); without it a second one of the same document answers "busy". */
  transfers?: Transfers;
}

/** Inside `Placing.local`, with the tree as it is now. */
export type PlaceDeps = DownloadDeps & RelocateDeps;

/**
 * A run's stop, shared by the downloads it runs at once. A transfer that stops the run (no login, a 429/5xx, no network) says so
 * the moment it ends, before its own cleanup, so no other download starts after it; and a download whose turn comes after that
 * starts no transfer.
 */
export interface DownloadHalt {
  /** Ends once a pause ILIAS asked for is stored. */
  note(stop: RunStop): Promise<void>;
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
  deps: PlaceDeps,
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
 * Back to how the row was before the download (`started`), counting a failure; the temporary file goes. When ILIAS listed a newer
 * upload meanwhile, the end says nothing about that one: its count starts afresh (`updateDocument`) and stays so.
 */
async function failed(
  deps: PlaceDeps,
  started: DocumentRow,
  at: number,
  result: DownloadResult,
): Promise<DownloadResult> {
  await deps.fs.remove(tempPathOf(started.id)).catch(() => undefined);
  // A successor took its row over meanwhile (`successor.ts`).
  const current = deps.tree.documents.get(started.id);
  if (!current) return result;
  const patch: Partial<DocumentRow> = { file: hasFile(current) ? "local" : "remote", downloadStartedAt: null };
  const sameUpload = current.listing === started.listing;
  if (sameUpload && result.kind === "oversize") patch.oversize = true;
  if (sameUpload && result.kind === "failed") {
    const failures = started.failures + 1;
    Object.assign(patch, { failures, retryAt: at + downloadRetryDelay(failures) });
  }
  await patchDocument(deps.store, deps.tree, started.id, patch);
  return result;
}

type Begun = { kind: "started"; started: DocumentRow } | { kind: "done"; result: DownloadResult };

/** Takes the document for this download (its lease) and clears the temporary file. */
async function begin(deps: PlaceDeps, id: string, now: number): Promise<Begun> {
  const started = (await deps.store.document(id)) ?? deps.tree.documents.get(id);
  if (!started) return { kind: "done", result: { kind: "failed", problem: "not-found" } };
  setDocument(deps.tree, started);
  if (started.file === "downloading" && now - (started.downloadStartedAt ?? 0) < DOWNLOAD_LEASE_MS)
    return { kind: "done", result: { kind: "busy" } };
  // Loaded since the caller's tree was read: a tapped file passed the queue of the sync that comes to it now.
  const path = started.file === "local" && started.fileListing === started.listing ? documentPath(deps.tree, id) : null;
  if (path !== null && (await deps.fs.exists(path))) return { kind: "done", result: { kind: "unchanged" } };
  // Only a tap loads a file the student deleted, and brings it back.
  await patchDocument(deps.store, deps.tree, id, { file: "downloading", downloadStartedAt: now, deletedAt: null });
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
  return once(deps.transfers, id, async (urgency) => {
    const result = await transfer(deps, id, maxBytes, urgency);
    // A tap that waited for this download reads the pause next.
    if (result.kind === "stopped") await deps.halt?.note(result.stop);
    return result;
  });
}

async function transfer(
  deps: DownloadDeps,
  id: string,
  maxBytes: number,
  urgency: Urgency | undefined,
): Promise<DownloadResult> {
  const inPlace = <T>(work: (here: PlaceDeps) => Promise<T>) =>
    onTree(deps.placing, deps.store, (tree) => work({ ...deps, tree }));
  const now = deps.clock.now();
  const begun = await inPlace(async (here): Promise<Begun> => {
    const stop = deps.halt?.stopped() ?? null;
    return stop ? { kind: "done", result: { kind: "stopped", stop } } : begin(here, id, now);
  });
  if (begun.kind === "done") return begun.result;
  const { started } = begun;
  const endWith = (result: DownloadResult) => {
    // Before the cleanup waits its turn: a stop holds the next start at once.
    if (result.kind === "stopped") void deps.halt?.note(result.stop);
    return inPlace((here) => failed(here, started, now, result));
  };
  // Asked again: a stop can come while the lease and the temporary file are set up.
  const stop = deps.halt?.stopped() ?? null;
  if (stop) return inPlace((here) => failed(here, started, now, { kind: "stopped", stop }));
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
  return inPlace(async (here) => {
    const current = here.tree.documents.get(id);
    const fail = (result: DownloadResult) => failed(here, started, now, result);
    if (!current) return fail({ kind: "failed", problem: "not-found" });
    // The upload it loaded is the one listed when it started.
    return place(here, { ...current, listing: started.listing }, file, fail);
  });
}

/** The downloaded file into place; `current` is its row as it is now, with the listing the download started from. */
async function place(
  deps: PlaceDeps,
  current: DocumentRow,
  outcome: Extract<DownloadOutcome, { kind: "ok" }>,
  fail: (result: DownloadResult) => Promise<DownloadResult>,
): Promise<DownloadResult> {
  const now = deps.clock.now();
  const id = current.id;
  const temp = tempPathOf(id);
  const hadFile = hasFile(current);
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
