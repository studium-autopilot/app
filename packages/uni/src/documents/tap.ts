/**
 * Downloading one document because the student tapped it: also files over the automatic limit and files the student deleted.
 * A video in page content needs a fresh listing of its page first, because its URL carries a short-lived token.
 */
import type { Clock } from "@studium-autopilot/core";
import type { RunQueue } from "../alma/session";
import { isUniError, noAnswerOf } from "../errors";
import { raise } from "../http/throttle";
import type { AbortSignalLike } from "../http/transport";
import type { IliasClient } from "../ilias/client";
import { downloadFile, TAP_DOWNLOAD_MAX_BYTES, type DownloadResult, type RunStop } from "./download";
import type { Transfers } from "./transfers";
import type { FileSystem, PageTexts } from "./fileSystem";
import type { NamingCatalog } from "./names";
import { applyListing } from "./reconcile";
import type { SyncStop } from "./report";
import { recordUnavailable } from "./schedule";
import type { DocumentStore } from "./store";
import { documentPath, loadTree, patchDocument, type DocumentTree } from "./tree";
import type { DownloadProblem, ListingProblem, NewVersion } from "./types";

export interface DownloadDocumentDeps {
  client: IliasClient;
  store: DocumentStore;
  fs: FileSystem;
  pageTexts: PageTexts;
  clock: Clock;
  /** The student's catalog, for the names of files the tap lists or downloads (`documentFileName`). */
  catalog: NamingCatalog;
  signal?: AbortSignalLike | null;
  /** The app's running downloads: one of this document is waited for instead of answered as "busy". */
  transfers?: Transfers;
  /** The queue the syncs change the tree, the files and the store in (`SyncDeps.local`). */
  local?: RunQueue;
}

export type DownloadDocumentResult =
  | { kind: "ok"; path: string; newVersion: NewVersion | null }
  | { kind: "unknown-document" }
  /** The page video is no longer on its page. */
  | { kind: "gone" }
  /** Another download of this document is running. */
  | { kind: "busy" }
  | { kind: "failed"; problem: DownloadProblem | ListingProblem }
  | { kind: "stopped"; stop: SyncStop };

async function stopped(deps: DownloadDocumentDeps, stop: RunStop): Promise<DownloadDocumentResult> {
  if (stop.reason !== "unavailable") return { kind: "stopped", stop };
  const until = await recordUnavailable(deps.store, deps.clock.now(), stop.retryAfterSeconds);
  return { kind: "stopped", stop: { reason: "unavailable", status: stop.status, until } };
}

/** Lists the video's content page again; null when the document is fresh now. */
async function refreshVideo(
  deps: DownloadDocumentDeps,
  tree: DocumentTree,
  id: string,
  local: RunQueue,
): Promise<DownloadDocumentResult | null> {
  const document = tree.documents.get(id);
  const container = document ? tree.containers.get(document.parentId) : undefined;
  if (!container) return { kind: "gone" };
  let read: Awaited<ReturnType<IliasClient["container"]>>;
  try {
    read = await deps.client.container({ refId: container.id, type: container.type }, deps.signal ?? null);
  } catch (error) {
    if (!isUniError(error)) throw error;
    if (error.kind === "aborted") return { kind: "stopped", stop: { reason: "aborted" } };
    const noAnswer = noAnswerOf(error);
    return noAnswer ? { kind: "stopped", stop: { reason: noAnswer } } : { kind: "failed", problem: "unknown" };
  }
  if (read.kind === "login") return { kind: "stopped", stop: { reason: "login", attempt: null } };
  if (read.kind === "login-failed") return { kind: "stopped", stop: { reason: "login", attempt: read.attempt } };
  if (read.kind === "unavailable")
    return stopped(deps, { reason: "unavailable", status: read.status, retryAfterSeconds: read.retryAfterSeconds });
  if (read.kind !== "ok") return { kind: "failed", problem: read.kind };
  const { items } = read.value;
  return local(async () => {
    // A sync beside the tap may have changed the folder while its page loaded.
    const now = await loadTree(deps.store);
    const folder = now.containers.get(container.id);
    if (folder) {
      const files = { fs: deps.fs, store: deps.store, tree: now, now: deps.clock.now(), catalog: deps.catalog };
      await applyListing(files, folder, items);
    }
    return now.documents.get(id)?.removedAt === null ? null : { kind: "gone" };
  });
}

/** What a download's end is to the student who tapped the file. */
async function answered(
  id: string,
  deps: DownloadDocumentDeps,
  result: DownloadResult,
): Promise<DownloadDocumentResult> {
  switch (result.kind) {
    case "downloaded":
    case "unchanged": {
      // Where the file is now: a sync beside the tap may have moved its folder.
      const path = documentPath(await loadTree(deps.store), id);
      if (path === null) return { kind: "failed", problem: "file-system" };
      return { kind: "ok", path, newVersion: result.kind === "downloaded" ? result.newVersion : null };
    }
    case "busy":
      return { kind: "busy" };
    case "oversize":
      return { kind: "failed", problem: "too-large" };
    case "failed":
      return { kind: "failed", problem: result.problem };
    case "stopped":
      return stopped(deps, result.stop);
  }
}

/**
 * The end of the download this tap found running, or null when the tap loads the file itself: only over the limit for files loaded
 * ahead, or when that work was given up and the tap wasn't. Any other end is the tap's too. Asking again at once would send the
 * password a second time after an unclear login, ask ILIAS in the pause it just asked for, or wait out a closed network twice.
 */
async function joined(id: string, deps: DownloadDocumentDeps): Promise<DownloadDocumentResult | null> {
  const running = deps.transfers?.get(id);
  if (!running) return null;
  raise(running.urgency);
  const result = await running.end.catch(() => null);
  if (!result || result.kind === "oversize") return null;
  if (result.kind !== "stopped") return answered(id, deps, result);
  const { stop } = result;
  if (stop.reason === "aborted" && deps.signal?.aborted !== true) return null;
  if (stop.reason !== "unavailable") return { kind: "stopped", stop };
  // Whoever met the 429/5xx counts it; counted here too, the next pause would be longer than one answer asks for.
  const until = (await deps.store.syncState()).backoffUntil ?? deps.clock.now();
  return { kind: "stopped", stop: { reason: "unavailable", status: stop.status, until } };
}

export async function downloadDocument(id: string, deps: DownloadDocumentDeps): Promise<DownloadDocumentResult> {
  const other = await joined(id, deps);
  if (other) return other;
  const local: RunQueue = deps.local ?? ((work) => work());
  const reload = () => loadTree(deps.store);
  let tree = await reload();
  const document = tree.documents.get(id);
  if (!document) return { kind: "unknown-document" };
  if (document.type === "mob") {
    const refused = await refreshVideo(deps, tree, id, local);
    if (refused) return refused;
    tree = await reload();
  }
  // A tap brings back a file the student deleted.
  if (document.deletedAt !== null) await patchDocument(deps.store, tree, id, { deletedAt: null });
  const result = await downloadFile(
    { ...deps, tree, reload, local, signal: deps.signal ?? null },
    id,
    TAP_DOWNLOAD_MAX_BYTES,
  );
  return answered(id, deps, result);
}
