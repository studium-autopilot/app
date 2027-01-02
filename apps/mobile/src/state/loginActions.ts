/**
 * The Uni-Login's actions (`createAppStore` spreads them into its own): signing in (demo or real), another account, signing out.
 * Each first waits for the work that would otherwise carry what the mode or account it leaves holds into the one it enters: a
 * refresh, a tapped download, "Datei hinzufügen", the search index, a move of the files, a push to the student's server, a sync.
 *
 * They also wait for each other. A sign-in goes on for some seconds after its password is stored (it looks for the calendar
 * links): one that began meanwhile, or a sign-out, would find these links as its own. None waits for good: every request of a
 * sign-in has a time limit, and one that failed lets the next go on.
 */
import type { ChapterList } from "@studium-autopilot/core";
import { isDemoUsername } from "@studium-autopilot/demo";
import { enterDemo, leaveDemo, mayEnterDemo } from "../services/demo";
import { connectUniLogin, disconnectUniLogin } from "../services/login";
import { clearAttachments, closeMailbox } from "../services/mail";
import { stopMirrorPush } from "../services/mirror/push";
import type { Runtime } from "../services/runtime";
import type { AccountActions } from "./connections";
import type { Act } from "./learningActions";
import type { Running } from "./running";

export interface LoginWork {
  /** The sign-in or sign-out that runs. */
  changing: Running;
  /** Resolves once no refresh, "Datei hinzufügen" or tapped download runs. */
  settled(): Promise<void>;
  syncs: { idle(): Promise<void>; run(r: Runtime): Promise<void> };
  /** A full refresh, started without waiting for it. */
  refresh(r: Runtime): void;
  /** Reminders and widgets after the dates changed. */
  datesChanged(r: Runtime): Promise<void>;
  chapterLists(r: Runtime): readonly ChapterList[];
}

/** Nothing runs any more that reads or writes the data a change of mode replaces. */
async function quiet(r: Runtime, work: LoginWork): Promise<void> {
  // A sync never writes the demo's invented data, nor merges into it.
  await work.syncs.idle();
  await stopMirrorPush(r);
  await work.settled();
  await Promise.allSettled([r.docs.indexing, r.docs.storageSettling]);
}

export function loginActions(act: Act, work: LoginWork): Pick<AccountActions, "saveUniLogin" | "removeUniLogin"> {
  const inTurn = <T>(change: () => Promise<T>): Promise<T> => {
    const run = work.changing.now ? work.changing.now.then(change) : change();
    work.changing.hold(run);
    return run;
  };
  const actions = {
    saveUniLogin: act(async (r, userName: string, password: string) => {
      if (isDemoUsername(userName)) {
        await quiet(r, work);
        if (!mayEnterDemo(r)) return "rejected";
        await enterDemo(r, work.chapterLists);
        work.refresh(r);
        return "demo";
      }
      // Real credentials end the demo: its invented data must not mix with the student's.
      if (r.device.demo) {
        await quiet(r, work);
        await leaveDemo(r);
        void work.syncs.run(r).catch(() => undefined);
      } else if (r.uni.login.userName !== null && userName.trim() !== r.uni.login.userName) {
        // Another account replaces the one signed in: a refresh of the old one must not land after its data went.
        await work.settled();
      }
      const outcome = await connectUniLogin(r, userName, password);
      if (outcome === "verified") work.refresh(r);
      return outcome;
    }),
    removeUniLogin: act(async (r) => {
      // What runs for the account stops as cleanly as on leaving the app, instead of going on for minutes, still signed in.
      r.uni.work.abort();
      await work.settled();
      r.uni.work = new AbortController();
      await closeMailbox(r);
      await clearAttachments(r).catch(() => undefined);
      // Neither deletes anything in iCloud: leaving the demo brings the student's synced data back.
      if (r.device.demo) {
        await leaveDemo(r);
        void work.syncs.run(r).catch(() => undefined);
      } else await disconnectUniLogin(r);
      // Reminders and widgets showed the signed-out dates until the next refresh.
      await work.datesChanged(r);
    }),
  };
  return {
    saveUniLogin: (userName, password) => inTurn(() => actions.saveUniLogin(userName, password)),
    removeUniLogin: () => inTurn(() => actions.removeUniLogin()),
  };
}
