/**
 * Downloading one document because the student tapped it: also files over the automatic limit and files the student deleted.
 * A video in page content needs a fresh listing of its page first, because its URL carries a short-lived token.
 */
import type { Clock } from "@studium-autopilot/core";
import { isUniError, noAnswerOf } from "../errors";
import { raise } from "../http/throttle";
import type { AbortSignalLike } from "../http/transport";
import type { IliasClient } from "../ilias/client";
import { downloadFile, TAP_DOWNLOAD_MAX_BYTES, type RunStop } from "./download";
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
  await applyListing(
    { fs: deps.fs, store: deps.store, tree, now: deps.clock.now(), catalog: deps.catalog },
    container,
    read.value.items,
  );
  return tree.documents.get(id)?.removedAt === null ? null : { kind: "gone" };
}

export async function downloadDocument(id: string, deps: DownloadDocumentDeps): Promise<DownloadDocumentResult> {
  // The sync is loading it already: its end is this tap's, unless it ended without the file (the run's budget, a broken connection).
  const running = deps.transfers?.get(id);
  if (running) raise(running.urgency);
  const joined = await running?.end.catch(() => null);
  if (joined?.kind === "downloaded" || joined?.kind === "unchanged") {
    const path = documentPath(await loadTree(deps.store), id);
    if (path !== null) return { kind: "ok", path, newVersion: joined.kind === "downloaded" ? joined.newVersion : null };
  }
  const tree = await loadTree(deps.store);
  const document = tree.documents.get(id);
  if (!document) return { kind: "unknown-document" };
  if (document.type === "mob") {
    const refused = await refreshVideo(deps, tree, id);
    if (refused) return refused;
  }
  // A tap brings back a file the student deleted.
  if (document.deletedAt !== null) await patchDocument(deps.store, tree, id, { deletedAt: null });
  const result = await downloadFile({ ...deps, tree, signal: deps.signal ?? null }, id, TAP_DOWNLOAD_MAX_BYTES);
  switch (result.kind) {
    case "downloaded":
    case "unchanged": {
      const path = documentPath(tree, id);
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
