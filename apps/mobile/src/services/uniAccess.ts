/**
 * Sessions, logins, the ILIAS client, Alma runs and feed links for one piece of work (a refresh, a login, a tap). The
 * throttles are the whole app's (`Throttles`), so the limits hold across overlapping work, and so is the timeout probe, so its answer serves every piece of work; the client is new per
 * piece of work, because a failed login sticks to a client until it is replaced. Logins of ILIAS and Alma take turns app-wide: work
 * on both at once (Alma's "Belegungen" beside the documents) never sends the password twice before the first answer is recorded,
 * so a rejected one locks the login before the other service could send it again.
 */
import { berlinToday, type Clock } from "@studium-autopilot/core";
import {
  SERVICE_HOSTS,
  THROTTLE,
  almaPasswordLogin,
  attemptLogin,
  createAlma,
  createRunQueue,
  createIliasClient,
  createSession,
  createThrottle,
  renewFeedLink,
  shibbolethPasswordLogin,
  type AbortSignalLike,
  type Alma,
  type FeedId,
  type FeedRead,
  type FeedRenewalStore,
  type HostContact,
  type Lane,
  type IliasClient,
  type Login,
  type LoginStateStore,
  type RenewResult,
  type RunQueue,
  type Session,
  type Sleep,
  type Throttle,
  type TimeoutProbe,
  type Transport,
  type Trigger,
} from "@studium-autopilot/uni";

/**
 * Shared by the whole app: the request throttles, the queue that keeps Alma runs apart (one cookie jar), and the one that lets one
 * login of ILIAS or Alma run at a time.
 */
export interface Throttles {
  ilias: Throttle;
  alma: Throttle;
  /** The Studierendenwerk's meal plans. */
  mensa: Throttle;
  /** The university's website, for the timeout probe. */
  uniWeb: Throttle;
  almaRuns: RunQueue;
  logins: RunQueue;
}

/** Real limits; demo mode passes `noWait`, since the fake university needs no protection. */
export function createThrottles(clock: Clock, sleep: Sleep, noWait = false): Throttles {
  if (noWait) {
    const free: Throttle = { acquire: async () => () => undefined };
    return { ilias: free, alma: free, mensa: free, uniWeb: free, almaRuns: createRunQueue(), logins: createRunQueue() };
  }
  return {
    ilias: createThrottle(THROTTLE.ilias, { clock, sleep }),
    alma: createThrottle(THROTTLE.alma, { clock, sleep }),
    mensa: createThrottle(THROTTLE.mensa, { clock, sleep }),
    uniWeb: createThrottle(THROTTLE["uni-web"], { clock, sleep }),
    almaRuns: createRunQueue(),
    logins: createRunQueue(),
  };
}

/** Ends the sessions of ILIAS, the IdP and Alma on this device, the ILIAS session kept across starts included. */
export const forgetUniSessions = (transport: Transport): Promise<void> =>
  transport.clearCookies([...SERVICE_HOSTS.ilias, ...SERVICE_HOSTS.alma]);

export interface UniAccessDeps {
  transport: Transport;
  throttles: Throttles;
  clock: Clock;
  userAgent: string;
  userName: string;
  /** Reads the password from the Keychain; called by the login flows right before their POST. */
  readPassword(): Promise<string | null>;
  loginStore: LoginStateStore;
  renewalStore: FeedRenewalStore;
  /** "user" for a tap (may retry a paused login), "background" for automatic refreshes. */
  trigger: Trigger;
  /** "now" while the student waits for this work (a tapped file): it passes everything the app loads on its own. */
  lane?: Lane;
  /** The app's one probe of the university's website, asked after an ILIAS or Alma timeout without an answer. */
  probe: TimeoutProbe;
  /** When each host last answered: a host silent for a while gets a short wait for its first answer. */
  contact: HostContact;
}

export interface UniAccess {
  iliasSession: Session;
  almaSession: Session;
  iliasLogin: Login;
  client: IliasClient;
  alma: Alma;
  /** ILIAS or Alma took the password in this piece of work, not only a session from before. */
  passwordTaken(): boolean;
  /** The feed's link through the login: the ILIAS calendar subscription or the Alma timetable export. */
  discoverFeed(feed: FeedId): Promise<FeedRead>;
  /** A new link for one that stopped working, at most once a day per feed (`renewFeedLink`). */
  renewFeed(feed: FeedId, currentUrl: string): Promise<RenewResult>;
}

export function createUniAccess(deps: UniAccessDeps): UniAccess {
  const { clock, loginStore: store } = deps;
  const session = (service: "ilias" | "alma") =>
    createSession({
      service,
      transport: deps.transport,
      throttle: deps.throttles[service],
      userAgent: deps.userAgent,
      ...(deps.lane ? { lane: deps.lane } : {}),
      probe: deps.probe,
      contact: deps.contact,
    });
  const iliasSession = session("ilias");
  const almaSession = session("alma");
  const credentials = { username: deps.userName, readPassword: deps.readPassword };
  const iliasLogin = shibbolethPasswordLogin(credentials);
  const almaLogin = almaPasswordLogin(credentials);
  let taken = false;
  const signIn = (login: Login, session: Session, signal: AbortSignalLike | null) =>
    deps.throttles.logins(async () => {
      const attempt = await attemptLogin({ login, session, store, clock, trigger: deps.trigger, signal });
      if (attempt.kind === "done" && attempt.outcome.kind === "ok" && attempt.outcome.passwordSent) taken = true;
      return attempt;
    });
  const client = createIliasClient({
    session: iliasSession,
    today: () => berlinToday(clock),
    logIn: (one, signal) => signIn(iliasLogin, one, signal),
  });
  const alma = createAlma({
    session: almaSession,
    logIn: (one, signal) => signIn(almaLogin, one, signal),
    runs: deps.throttles.almaRuns,
  });
  const discover: Record<FeedId, () => Promise<FeedRead>> = {
    "ilias-calendar": () => client.calendarFeedUrl(),
    "alma-timetable": () => alma.timetableFeedUrl(),
  };
  return {
    iliasSession,
    almaSession,
    iliasLogin,
    client,
    alma,
    passwordTaken: () => taken,
    discoverFeed: (feed) => discover[feed](),
    renewFeed: (feed, currentUrl) =>
      renewFeedLink(feed, currentUrl, { discover: discover[feed], store: deps.renewalStore, clock }),
  };
}
