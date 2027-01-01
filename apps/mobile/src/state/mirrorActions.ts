/**
 * The mirror's part of the store (`state/mirror.ts`, `services/mirror/`): its actions, which `createAppStore` spreads into its
 * own, and the push the store starts itself after each refresh, in the foreground and in the background task. A push never
 * fails anything else: a failure is only reported and stays the mirror's problem.
 */
import { FOREGROUND_PUSH_MS, pushMirror } from "../services/mirror/push";
import { backgroundBudget } from "../services/backgroundRounds";
import type { RefreshRequest } from "../services/refresh";
import * as setup from "../services/mirror/setup";
import type { Runtime } from "../services/runtime";
import type { Act } from "./learningActions";
import type { MirrorActions } from "./mirror";

/** A push in the foreground: up to five minutes, the rest at the next one. */
export const pushInForeground = (r: Runtime): Promise<void> => pushMirror(r, r.deps.clock.now() + FOREGROUND_PUSH_MS);

/**
 * After a refresh: in the background task with what is left of its budget (the task waits for it), else in the foreground.
 * Resolves when the push is done: the store holds iOS's time after leaving for it.
 */
export function pushAfterRefresh(r: Runtime, request: RefreshRequest, startedAt: number): Promise<void> {
  if (request.kind !== "background") return pushInForeground(r);
  if (request.expired?.aborted) return Promise.resolve();
  return pushMirror(r, startedAt + (request.budgetMs ?? backgroundBudget(request.round)));
}

export function mirrorActions(act: Act): MirrorActions {
  /** An action after which the queue goes on at once, in the foreground. */
  const pushing = <A extends unknown[], R>(work: (r: Runtime, ...args: A) => Promise<R>) =>
    act(async (r: Runtime, ...args: A) => {
      const result = await work(r, ...args);
      void pushInForeground(r);
      return result;
    });
  return {
    checkMirrorLogin: act((r, login) => setup.checkTyped(r, login)),
    enableMirror: pushing((r, login) => setup.enableMirror(r, login)),
    checkMirror: pushing((r) => setup.checkStored(r)),
    setMirrorOn: pushing((r, on) => setup.setMirrorOn(r, on)),
    takeOverMirror: pushing((r) => setup.takeOverMirror(r)),
    deleteMirrorOnServer: act((r) => setup.deleteOnServer(r)),
    forgetMirror: act((r) => setup.forgetMirror(r)),
  };
}
