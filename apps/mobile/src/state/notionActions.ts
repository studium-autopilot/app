/**
 * The Notion link's part of the store (`state/notion.ts`, `services/notion/`): its actions, and the syncs the store starts
 * itself: after a refresh, when the app comes to the front, and a few seconds after the student changed something.
 */
import { backgroundBudget } from "../services/backgroundRounds";
import * as setup from "../services/notion/setup";
import { FOREGROUND_SYNC_MS, runNotion, stopNotion, type NotionWork } from "../services/notion/sync";
import type { RefreshRequest } from "../services/refresh";
import type { Runtime } from "../services/runtime";
import type { Act } from "./learningActions";
import type { NotionActions } from "./notion";

/** Several ticks in a row go as one sync. */
const AFTER_CHANGE_MS = 5_000;

export interface NotionSyncs {
  inForeground(r: Runtime): Promise<void>;
  afterRefresh(r: Runtime, request: RefreshRequest, startedAt: number): Promise<void>;
  /** The student changed something in the app. */
  changed(r: Runtime): void;
  /** No later sync starts, and the running one ends. */
  close(r: Runtime): Promise<void>;
}

export function notionSyncs(work: NotionWork): NotionSyncs {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const inForeground = (r: Runtime) => runNotion(r, work, r.deps.clock.now() + FOREGROUND_SYNC_MS);
  const cancel = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  return {
    inForeground,
    afterRefresh(r, request, startedAt) {
      if (request.kind !== "background") {
        void inForeground(r);
        return Promise.resolve();
      }
      return request.expired?.aborted
        ? Promise.resolve()
        : runNotion(r, work, startedAt + backgroundBudget(request.round));
    },
    changed(r) {
      if (!r.device.notion.on) return;
      cancel();
      timer = setTimeout(() => {
        timer = null;
        void inForeground(r);
      }, AFTER_CHANGE_MS);
    },
    close: (r) => (cancel(), stopNotion(r)),
  };
}

export function notionActions(act: Act, syncs: NotionSyncs): NotionActions {
  return {
    startConnect: act((r) => setup.startConnect(r)),
    finishConnect: act(async (r, back) => {
      const end = await setup.finishConnect(r, back);
      if (end.kind === "connected") void syncs.inForeground(r);
      return end;
    }),
    setNotionOn: act(async (r, on) => {
      await setup.setNotionOn(r, on);
      void syncs.inForeground(r);
    }),
    syncNow: act(async (r) => void syncs.inForeground(r)),
    startOver: act(async (r) => {
      await setup.startOver(r);
      void syncs.inForeground(r);
    }),
    disconnect: act((r) => setup.disconnect(r)),
  };
}
