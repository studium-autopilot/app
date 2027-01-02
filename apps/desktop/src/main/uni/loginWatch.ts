/**
 * The login rules (AGENTS.md › Promises) kept by the main process itself, with packages/uni's policy (`decideAttempt`,
 * `recordOutcome`), for the stored password only, whatever the renderer believes: a rejected password stays locked until the
 * student enters one again, an unclear answer pauses that service for 24 h, a consent or second-factor page holds it until a login
 * worked. The outcome is read from the answer to the login POST that carried the stored password, or to the redirect it gave
 * (`answer.ts`); a redirect whose target was never fetched counts as unclear, a POST that got no answer at all changes nothing.
 * Only one login POST with the stored password per service is out at a time: it is claimed before the vault is read, so two sent
 * at once can't both pass the rules. A POST the server answered but whose answer the main process couldn't read (too large, the
 * renderer gave up on it) counts as unclear, so no page of the renderer's choosing can hide a rejection.
 *
 * What the page says about a tap counts for nothing here. Every use of the stored password is background, except that one real
 * click or key press in the window (`pressed`, from `press.ts`) allows exactly one login after an unclear answer or a consent
 * page, as a tap does on the phone (Philip, 02.01.2027). The next one needs a new press, also when this one failed; a press isn't
 * good for a service that already tried since, and none gets past a rejection or a login still unanswered.
 *
 * The Postfach's logins (service "mail") follow the same rules: the mail gate claims the login before it writes the stored
 * password into a PLAIN login, so a second one while it is unanswered is refused and pauses mail, and reports the server's answer
 * itself (`mail/line.ts`, `mail/loginAnswer.ts`).
 */
import type { Clock } from "@studium-autopilot/core";
import {
  INITIAL_LOGIN_STATE,
  decideAttempt,
  recordOutcome,
  resolveUrl,
  type LoginOutcome,
  type LoginState,
  type LoginStateStore,
  type Page,
  type Trigger,
} from "@studium-autopilot/uni";
import { UNANSWERED, passwordAnswer } from "./answer";
import type { DesktopService } from "./services";

const REDIRECTS = new Set([301, 302, 303, 307, 308]);

type LoginService = "ilias" | "alma" | "mail";

/**
 * How a request failed: `no-answer`, the server never answered (network, a timeout before its first byte), which says nothing about
 * the password; `unread`, it may have answered but the answer wasn't read (too large, a timeout in its body, the renderer aborted).
 */
export type Failure = "no-answer" | "unread";

export interface LoginWatch {
  /** The student clicked or pressed a key in the window. */
  pressed(): void;
  /** Whether the stored password may go to the service now; asking uses up the press that allows it. */
  mayUseStored(service: DesktopService | "mail"): Promise<boolean>;
  /**
   * The login POST with the stored password, claimed before the vault is read: null when it may not go now. When it may, it is out
   * from here (its answer or the redirect's decides); `release` when it never went out (no password stored, the vault failed).
   */
  claim(service: DesktopService): Promise<{ release(): void } | null>;
  /** A request of the service got its answer; `carriedStored`: it was the login POST with the stored password. */
  answered(service: DesktopService, requestUrl: string, page: Page, carriedStored: boolean): Promise<void>;
  /**
   * A request of the service failed. The login POST with no answer changes nothing; with one unread, or the redirect's target not
   * read for any reason, the outcome is unclear (24 h pause).
   */
  failed(service: DesktopService, requestUrl: string, carriedStored: boolean, failure: Failure): Promise<void>;
  /**
   * The mail gate's login with the stored password: null when it may not go now. When it may, it counts as out from here until
   * the claim's `answered` or `released`; another one meanwhile is refused and counts as unanswered (24 h pause), as for ILIAS.
   */
  mailClaim(): Promise<MailClaim | null>;
  /** The student saved a password: the rules start over, as `verifyCredentials` does on the phone. */
  reset(): Promise<void>;
}

/** One mail login with the stored password that went out (or is about to). */
export interface MailClaim {
  /** The mail server's answer to it (`mail/loginAnswer.ts`). */
  answered(outcome: LoginOutcome): Promise<void>;
  /** It got no answer (the server went away, the wait ended) or never went out: nothing is known about the password. */
  released(): void;
}

/** How long a press may wait for its login: a tapped refresh reads the login's pages first, each up to a minute (`LIMITS`). */
const PRESS_LASTS_MS = 2 * 60 * 1000;

const isLoginService = (service: DesktopService | "mail"): service is LoginService =>
  service === "ilias" || service === "alma" || service === "mail";

export function createLoginWatch(deps: { store: LoginStateStore; clock: Clock }): LoginWatch {
  let state: LoginState | null = null;
  let claims = 0;
  /** The last press no held-back login has used up, and the services that tried to log in since. */
  let press: { at: number; tried: Set<LoginService> } | null = null;
  /** Per service, the URL whose answer decides (the POST's redirect target), or the claim's `post#<n>` or `mail#<n>` while the login is out. */
  const awaiting = new Map<LoginService, string>();

  const current = async (): Promise<LoginState> => (state ??= await deps.store.load());
  const record = async (service: LoginService, outcome: LoginOutcome): Promise<void> => {
    awaiting.delete(service);
    await save(service, outcome);
  };
  const save = async (service: LoginService, outcome: LoginOutcome): Promise<void> => {
    state = recordOutcome(await current(), service, outcome, deps.clock.now());
    await deps.store.save(state);
  };

  /** Another login while one is unanswered: that one counts as unclear, and while it is still out nothing else goes, press or not. */
  const overlapped = (service: LoginService): Promise<void> =>
    /^(?:post|mail)#/.test(awaiting.get(service) ?? "") ? save(service, UNANSWERED) : record(service, UNANSWERED);

  const mayUseStored = async (service: DesktopService | "mail"): Promise<boolean> => {
    if (!isLoginService(service)) return false;
    const unanswered = awaiting.has(service);
    if (unanswered) await overlapped(service);
    const known = await current();
    const now = deps.clock.now();
    const allowed = (trigger: Trigger) => decideAttempt(known, service, trigger, now).allowed;
    if (allowed("background")) {
      press?.tried.add(service);
      return true;
    }
    if (unanswered || press === null || press.tried.has(service) || !allowed("user")) return false;
    const age = now - press.at;
    press = null;
    return age >= 0 && age <= PRESS_LASTS_MS;
  };

  return {
    pressed: () => void (press = { at: deps.clock.now(), tried: new Set() }),
    mayUseStored,
    async mailClaim() {
      if (!(await mayUseStored("mail"))) return null;
      // Another connection claimed it while the state was read: the same as a second login while one is unanswered.
      if (awaiting.has("mail")) {
        await overlapped("mail");
        return null;
      }
      // Each claim has its own key, so a late answer or release of an older one never ends a newer one's.
      const key = `mail#${++claims}`;
      awaiting.set("mail", key);
      const mine = () => awaiting.get("mail") === key;
      return {
        async answered(outcome) {
          if (mine()) awaiting.delete("mail");
          state = recordOutcome(await current(), "mail", outcome, deps.clock.now());
          await deps.store.save(state);
        },
        released() {
          if (mine()) awaiting.delete("mail");
        },
      };
    },
    async claim(service) {
      if (!isLoginService(service) || !(await mayUseStored(service))) return null;
      // Another POST claimed it while the state was read: as a second login while one is unanswered.
      if (awaiting.has(service)) {
        await overlapped(service);
        return null;
      }
      const key = `post#${++claims}`;
      awaiting.set(service, key);
      return { release: () => void (awaiting.get(service) === key && awaiting.delete(service)) };
    },
    async answered(service, requestUrl, page, carriedStored) {
      if (!isLoginService(service)) return;
      const expected = awaiting.get(service);
      if (carriedStored) {
        const location = page.headers.location;
        const next = REDIRECTS.has(page.status) && location ? resolveUrl(location, page.url) : null;
        if (next) awaiting.set(service, next);
        else await record(service, passwordAnswer(service, page));
      } else if (expected !== undefined && !expected.startsWith("post#") && expected === requestUrl) {
        await record(service, passwordAnswer(service, page));
      }
    },
    async failed(service, requestUrl, carriedStored, failure) {
      if (!isLoginService(service)) return;
      const expected = awaiting.get(service);
      if (carriedStored && failure === "no-answer") awaiting.delete(service);
      else if (carriedStored || (expected !== undefined && expected === requestUrl)) await record(service, UNANSWERED);
    },
    async reset() {
      awaiting.clear();
      state = INITIAL_LOGIN_STATE;
      await deps.store.save(state);
    },
  };
}
