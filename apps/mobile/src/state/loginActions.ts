/**
 * The Uni-Login's actions (`createAppStore` spreads them into its own): signing in (demo or real), another account, signing out.
 * Each first waits for the work that would otherwise carry what the mode or account it leaves holds into the one it enters: a
 * refresh, a tapped download, "Datei hinzufügen", the search index, a move of the files, a push to the student's server, a sync.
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

export interface LoginWork {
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

/**
 * Sign-ins and sign-outs, one after the other. A sign-in goes on once the password is stored (it looks for the calendar links),
 * and reads the stored password again for that: another sign-in meanwhile would put its own password there. Every request of a
 * sign-in has a time limit, so each turn ends, and one that failed holds up nobody.
 */
function turns() {
  let last: Promise<unknown> = Promise.resolve();
  return <A extends unknown[], T>(run: (...args: A) => Promise<T>) =>
    (...args: A): Promise<T> => {
      const mine = last.then(() => run(...args));
      last = mine.catch(() => undefined);
      return mine;
    };
}

export function loginActions(act: Act, work: LoginWork): Pick<AccountActions, "saveUniLogin" | "removeUniLogin"> {
  const inTurn = turns();
  return {
    saveUniLogin: inTurn(
      act(async (r, userName, password) => {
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
    ),
    removeUniLogin: inTurn(
      act(async (r) => {
        await work.settled();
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
    ),
  };
}
