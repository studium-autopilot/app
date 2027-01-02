/** Document download, search, and own-file actions for the app store. */
import type { ModuleCode } from "@studium-autopilot/core";
import {
  downloadOne,
  indexForSearch,
  markChangesSeen,
  markDocumentsSeen,
  prepareFile,
  preparePath,
  searchFiles,
} from "../services/documents";
import { visitFolders } from "../services/openedFolders";
import { addOwnFiles, listOwnFiles } from "../services/ownFiles";
import { isRefreshProblem, withClosed } from "../services/problems";
import { accessOf, type Runtime } from "../services/runtime";
import type { DocumentActions, PickedUpload } from "./documents";
import type { Act } from "./learningActions";

export interface DocumentActionDeps {
  runtime(): Promise<Runtime>;
  downloads: Set<Promise<unknown>>;
  waitUntilIdle(): Promise<void>;
  /** Resolves once no sign-in or sign-out runs: what an opened folder's sync writes after a sign-out would stay on the device. */
  accountSettled(): Promise<void>;
  /** "Datei hinzufügen" has the files to itself while it runs. */
  addingDone(): Promise<unknown>;
  holdAdding(run: Promise<unknown>): void;
  unawaited(work: Promise<unknown>, step: string): void;
}

export function documentActions(act: Act, deps: DocumentActionDeps): DocumentActions {
  return {
    downloadDocument: act(async (r, id) => {
      await r.docs.storageSettling;
      const access = accessOf(r, "user", undefined, "now");
      if (!access) return "no-login";
      const running = downloadOne(r, access.client, id);
      deps.downloads.add(running);
      const outcome = await running.finally(() => deps.downloads.delete(running));
      const closed =
        outcome === "vpn-required"
          ? withClosed(r.uni.refresh.problem === "vpn-required" ? r.uni.refresh.closed : null, "ilias")
          : null;
      if (isRefreshProblem(outcome)) r.uni.refresh = { ...r.uni.refresh, problem: outcome, closed };
      deps.unawaited(indexForSearch(r), "search");
      return outcome;
    }),
    visitFolders: async (folders) => {
      const r = await deps.runtime();
      await deps.addingDone();
      await deps.accountSettled();
      // The demo's documents change by its script alone, and a network found closed is asked by the refreshes, which wait longer.
      const closed = r.uni.refresh.problem === "vpn-required" || r.uni.refresh.problem === "offline";
      const access = r.device.demo || closed ? null : accessOf(r, "background");
      if (!access) return;
      const running = visitFolders(r, access.client, folders).catch((error: unknown) => {
        r.deps.onError?.(error, "documents");
        return false;
      });
      deps.downloads.add(running);
      const loaded = await running.finally(() => deps.downloads.delete(running));
      if (loaded) deps.unawaited(indexForSearch(r), "search");
    },
    searchDocuments: async (query) => searchFiles(await deps.runtime(), query),
    prepareFile: async (id) => prepareFile(await deps.runtime(), id),
    ownFiles: async (code: ModuleCode) => listOwnFiles(await deps.runtime(), code),
    addOwnFiles: async (code: ModuleCode, files: readonly PickedUpload[]) => {
      const r = await deps.runtime();
      await deps.waitUntilIdle();
      // In turn with the syncs and the moves between the device and iCloud Drive, also one that begins while this waits.
      const run = r.docs.syncs(() => addOwnFiles(r, code, files));
      deps.holdAdding(run);
      return run;
    },
    prepareOwnFile: async (path) => preparePath(await deps.runtime(), path),
    markDocumentsSeen: act((r, ids) => markDocumentsSeen(r, ids)),
    markChangesSeen: act((r, ids) => markChangesSeen(r, ids)),
  };
}
