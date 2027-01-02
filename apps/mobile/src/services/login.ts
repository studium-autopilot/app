/**
 * Connecting and disconnecting the university login. `verifyCredentials`
 * against ILIAS comes first: it clears the cookies and sends the password, and only an accepted password is stored (Keychain,
 * this device only). Alma is asked for its feed link only after that, so it never sees an unchecked password. The login state
 * stays on this device.
 */
import {
  INITIAL_LOGIN_STATE,
  verifyCredentials,
  type FeedId,
  type LoginAttempt,
  type LoginState,
  type LoginStateStore,
} from "@studium-autopilot/uni";
import { EMPTY_TIMETABLE, loadReference, replaceEvents, replaceTimetable } from "../data/referenceRepo";
import type { LoginOutcome } from "../state/connections";
import { NEVER_READ } from "./feedsRead";
import { refreshDocumentsView } from "./documents";
import { clearAttachments, closeMailbox } from "./mail";
import { stopMirrorPush } from "./mirror/push";
import { removeDocumentFiles } from "./reset";
import { accessOf, setDevice, setDevices, type Runtime } from "./runtime";
import { forgetUniSessions } from "./uniAccess";

/**
 * The package's result in the words the Uni-Login sheet needs. Only an error without an answer is `offline`, or `vpn-required`
 * when ILIAS didn't answer while the university's website did; an answer with an error status (5xx, 429) means ILIAS or the IdP
 * is down. New credentials have a fresh login state, so a refusal is unexpected. None of these locks or pauses anything.
 */
export function outcomeOf(attempt: LoginAttempt): LoginOutcome {
  if (attempt.kind === "refused") return attempt.reason === "rejected" ? "rejected" : "unclear";
  const outcome = attempt.outcome;
  switch (outcome.kind) {
    case "ok":
      // The cookies were cleared first, so an accepted login without the password would be a contract breach: not verified.
      return outcome.passwordSent ? "verified" : "unclear";
    case "rejected":
      return "rejected";
    case "missing-credentials":
      return "incomplete";
    case "interactive":
      return outcome.reason;
    case "unclear":
      return "unclear";
    case "unavailable":
      if (outcome.error === "vpn-required") return "vpn-required";
      return outcome.status === null || outcome.error === "network" || outcome.error === "timeout" ? "offline" : "down";
  }
}

/**
 * Feed links right after the login; a failure is retried by the next refresh. Before that refresh, because its own look counts as
 * the day's one try (`renewFeedLink`).
 */
export async function discoverFeeds(rt: Runtime): Promise<void> {
  const access = accessOf(rt, "user");
  if (!access) return;
  const { userName } = rt.uni.login;
  for (const feed of ["ilias-calendar", "alma-timetable"] as FeedId[]) {
    const link = await access.discoverFeed(feed).catch(() => null);
    // Signed out meanwhile, or another account: the link is no longer this login's.
    if (link?.kind === "ok" && rt.uni.login.userName === userName) await rt.credentials.setFeedUrl(feed, link.value);
  }
}

/** `findFeeds` false: the caller reads the student's degrees first and then finds the feed links (`discoverFeeds`). */
export async function connectUniLogin(
  rt: Runtime,
  userName: string,
  password: string,
  findFeeds = true,
): Promise<LoginOutcome> {
  const name = userName.trim();
  if (!name || !password) return "incomplete";
  const access = accessOf(rt, "user", { userName: name, password });
  if (!access) return "incomplete";
  rt.uni.login = { ...rt.uni.login, checking: true };
  rt.changed();
  // The new credentials get a login state of their own: a typo must not lock or pause the stored login, which may still work.
  let checked: LoginState = INITIAL_LOGIN_STATE;
  const scratch: LoginStateStore = { load: async () => checked, save: async (state) => void (checked = state) };
  let outcome: LoginOutcome;
  await setDevice(rt, "sessionUnclaimed", true);
  try {
    const attempt = await verifyCredentials({
      login: access.iliasLogin,
      session: access.iliasSession,
      store: scratch,
      clock: rt.deps.clock,
    });
    outcome = outcomeOf(attempt);
    if (outcome === "verified") {
      // Another account: what the one before brought (its dates, documents, search index, mail) must not show as the new one's.
      if (rt.uni.login.userName !== null && name !== rt.uni.login.userName) {
        // The data first: should the app end in between, they still have their account's name, which the next one replaces.
        await forgetAccountData(rt);
        await rt.credentials.clear();
      } else if (name !== rt.uni.login.userName) {
        await rt.credentials
          .setFeedUrl("ilias-calendar", null)
          .then(() => rt.credentials.setFeedUrl("alma-timetable", null));
      }
      await rt.credentials.save(name, password);
      await setDevice(rt, "sessionUnclaimed", false);
      await setDevice(rt, "loginState", checked);
      rt.uni.login = { userName: name, stored: true, checking: true };
      await setDevice(rt, "feedRenewal", {});
      rt.uni.degrees = null;
      if (findFeeds) await discoverFeeds(rt);
    }
  } finally {
    if (rt.device.sessionUnclaimed) await forgetUnclaimed(rt);
    rt.uni.login = { ...rt.uni.login, checking: false };
    rt.changed();
  }
  return outcome;
}

/** The session of credentials that weren't stored in the end; one that can't be deleted goes at the next start (`openRuntime`). */
const forgetUnclaimed = (rt: Runtime): Promise<void> =>
  forgetUniSessions(rt.deps.transport)
    .then(() => setDevice(rt, "sessionUnclaimed", false))
    .catch(() => undefined);

/**
 * The account's data on this device: its push to the student's server, its mailbox and cached attachments, its ILIAS and Alma
 * dates, the timetable's open changes, the enrolment check, the refresh's marks and the downloaded documents with their search
 * index. Central data stays.
 */
async function forgetAccountData(rt: Runtime): Promise<void> {
  await stopMirrorPush(rt);
  await closeMailbox(rt);
  await clearAttachments(rt).catch(() => undefined);
  await setDevices(rt, {
    feedRenewal: {},
    sessionChanges: [],
    enrollments: null,
    lastSuccessAt: null,
    feedsReadAt: NEVER_READ,
    documentsReadAt: null,
    lastProblem: null,
    lastClosed: null,
    almaReader: 0,
  });
  rt.uni.refresh = {
    ...rt.uni.refresh,
    lastSuccessAt: null,
    feedsReadAt: NEVER_READ,
    documentsReadAt: null,
    problem: null,
    closed: null,
  };
  await rt.db.transaction(async (tx) => {
    await replaceEvents(tx, "ilias", []);
    await replaceTimetable(tx, "alma", EMPTY_TIMETABLE);
  });
  try {
    await removeDocumentFiles(rt, true);
  } finally {
    rt.reference = await loadReference(rt.db);
  }
}

/** Signing out: credentials, login state and the account's data go (`forgetAccountData`). */
export async function disconnectUniLogin(rt: Runtime): Promise<void> {
  const access = accessOf(rt, "user");
  await access?.client.logOut().catch(() => undefined);
  // The session again after `logOut`, whose failure is let go. One that can't be deleted fails the sign-out like the password, but
  // only at the end: the account's data must be gone by then, or the next account would find it.
  const secrets = await Promise.allSettled([rt.credentials.clear(), forgetUniSessions(rt.deps.transport)]);
  try {
    await setDevice(rt, "loginState", INITIAL_LOGIN_STATE);
    await forgetAccountData(rt);
  } finally {
    // Signed out in memory too, whatever failed on the way: nothing may go on as the old account.
    rt.uni.login = { userName: null, stored: false, checking: false };
    rt.uni.degrees = null;
  }
  await refreshDocumentsView(rt);
  for (const one of secrets) if (one.status === "rejected") throw one.reason;
}
