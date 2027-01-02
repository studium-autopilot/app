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
import { connectUniLogin, disconnectUniLogin, discoverFeeds } from "../services/login";
import { clearAttachments, closeMailbox } from "../services/mail";
import { stopMirrorPush } from "../services/mirror/push";
import { readDegrees, uniReach } from "../services/recordedDegrees";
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

/**
 * Nothing runs any more under the account signed in. The first start's reading in Alma counts too: what it still brings belongs
 * to the account it began with, and would land after that one's data went.
 */
async function settled(r: Runtime, work: LoginWork): Promise<void> {
  await r.uni.firstReading;
  // Asked for again by the student, after the first reading failed.
  await r.uni.degrees;
  await work.settled();
}

/** Nothing runs any more that reads or writes the data a change of mode replaces. */
async function quiet(r: Runtime, work: LoginWork): Promise<void> {
  // A sync never writes the demo's invented data, nor merges into it.
  await work.syncs.idle();
  await stopMirrorPush(r);
  await settled(r, work);
  await Promise.allSettled([r.docs.indexing, r.docs.storageSettling]);
}

export function loginActions(act: Act, work: LoginWork): Omit<AccountActions, "refresh"> {
  const inTurn = <T>(change: () => Promise<T>): Promise<T> => {
    const run = work.changing.now ? work.changing.now.then(change) : change();
    work.changing.hold(run);
    return run;
  };
  const actions = {
    saveUniLogin: act(async (r, userName: string, password: string, degreesFirst = false) => {
      if (isDemoUsername(userName)) {
        await quiet(r, work);
        if (!mayEnterDemo(r)) return "rejected";
        await enterDemo(r, work.chapterLists);
        if (degreesFirst) void readDegrees(r);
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
        await settled(r, work);
      }
      const outcome = await connectUniLogin(r, userName, password, !degreesFirst);
      if (outcome !== "verified") return outcome;
      // The first start goes on at once, with the degrees as soon as Alma named them.
      if (degreesFirst)
        r.uni.firstReading = readDegrees(r)
          .then(() => discoverFeeds(r))
          // No link stored is a failure like any other: the refresh looks again.
          .catch(() => undefined)
          .finally(() => work.refresh(r));
      else work.refresh(r);
      return outcome;
    }),
    removeUniLogin: act(async (r) => {
      await settled(r, work);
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
    uniReach: act(uniReach),
    readDegrees: act(readDegrees),
    saveUniLogin: (userName, password, degreesFirst) =>
      inTurn(() => actions.saveUniLogin(userName, password, degreesFirst)),
    removeUniLogin: () => inTurn(() => actions.removeUniLogin()),
  };
}
