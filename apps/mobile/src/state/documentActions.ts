/** Document download, search, and own-file actions for the app store. */
import type { ModuleCode } from "@studium-autopilot/core";
import { downloadOne, indexForSearch, prepareFile, preparePath, searchFiles } from "../services/documents";
import { addOwnFiles, listOwnFiles } from "../services/ownFiles";
import { isRefreshProblem, withClosed } from "../services/problems";
import { accessOf, type Runtime } from "../services/runtime";
import type { PickedUpload } from "./documents";
import type { Act } from "./learningActions";
import type { AppActions } from "./store";
import { seenActions } from "./seenActions";

export interface DocumentActionDeps {
  runtime(): Promise<Runtime>;
  downloads: Set<Promise<unknown>>;
  waitUntilIdle(): Promise<void>;
  holdAdding(run: Promise<unknown>): void;
  unawaited(work: Promise<unknown>, step: string): void;
}

type DocumentActions = Pick<
  AppActions,
  | "downloadDocument"
  | "searchDocuments"
  | "prepareFile"
  | "ownFiles"
  | "addOwnFiles"
  | "prepareOwnFile"
  | "markDocumentsSeen"
  | "markChangesSeen"
  | "markTimetableChangesSeen"
>;

export function documentActions(act: Act, deps: DocumentActionDeps): DocumentActions {
  return {
    downloadDocument: act(async (r, id) => {
      await r.docs.storageSettling;
      const access = accessOf(r, "user");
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
    searchDocuments: async (query) => searchFiles(await deps.runtime(), query),
    prepareFile: async (id) => prepareFile(await deps.runtime(), id),
    ownFiles: async (code: ModuleCode) => listOwnFiles(await deps.runtime(), code),
    addOwnFiles: async (code: ModuleCode, files: readonly PickedUpload[]) => {
      const r = await deps.runtime();
      await deps.waitUntilIdle();
      const run = addOwnFiles(r, code, files);
      deps.holdAdding(run);
      return run;
    },
    prepareOwnFile: async (path) => preparePath(await deps.runtime(), path),
    ...seenActions(act),
  };
}
