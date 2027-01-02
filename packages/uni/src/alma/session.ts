/**
 * Alma login and runs. A run logs in (or finds the session an interrupted run left behind), does its work and logs out in every
 * exit, then forgets Alma's cookies. Runs never overlap anywhere in the app: all requests share the app's one cookie jar, so one
 * run's logout would end another run's session; every `createAlma` gets the app's one `RunQueue`. Alma brakes with 403 and 429;
 * both end a run as `unavailable`, like 5xx.
 */
import type { RecordedDegree } from "@studium-autopilot/core";
import { ALMA_ORIGIN, ALMA_PATHS } from "../config";
import { isUniError } from "../errors";
import { readFailed, type Read } from "../html/read";
import { parseHtml, type ElementNode } from "../html/tree";
import { unavailableStatus, type Page, type Session, type Unavailable } from "../http/session";
import type { AbortSignalLike } from "../http/transport";
import { resolveUrl, type FormField } from "../http/url";
import { loggedIn, type LoginAttempt, type LoginFailed } from "../login/attempt";
import { createLoginTrace, type Credentials, type Login, type LoginOutcome, type LoginStep } from "../login/types";
import { degreesTabRequest, readDegrees, showsDegrees } from "./degrees";
import { almaPageKind, almaSignature, classifyAlmaLoginFailure, readAlmaLoginForm } from "./pages";
import { readEnrollments, type AlmaEnrollments } from "./enrollments";
import { readTimetableFeedLink } from "./timetable";

/** Alma brakes with 403 as well as 429. */
export const ALMA_BRAKES = [403, 429];
const REDIRECTS = new Set([301, 302, 303, 307, 308]);

export function almaPasswordLogin(credentials: Credentials): Login {
  return { service: "alma", logIn: (session, signal) => logInToAlma(session, credentials, signal) };
}

async function logInToAlma(
  session: Session,
  credentials: Credentials,
  signal: AbortSignalLike | null,
): Promise<LoginOutcome> {
  const username = credentials.username.trim();
  if (!username) return { kind: "missing-credentials" };
  const trace = createLoginTrace();
  let step: LoginStep = "start";
  let passwordSent = false;
  const load = async (at: LoginStep, url: string, form?: FormField[]) => {
    step = at;
    const page = await session.fetchPage({
      url,
      ...(form ? { form } : {}),
      redirect: form ? "manual" : "follow",
      signal,
    });
    const root = parseHtml(page.body);
    trace.add(at, page.status, almaPageKind(root));
    return { page, root };
  };
  const unavailable = (page: Page): LoginOutcome | null =>
    unavailableStatus(page.status, page.headers, ALMA_BRAKES)
      ? { kind: "unavailable", passwordSent, step, status: page.status, error: null, trace: trace.toString() }
      : null;
  const unclear = (detail: string): LoginOutcome => ({
    kind: "unclear",
    passwordSent,
    step,
    trace: `${trace.toString()} [${detail}]`,
  });

  try {
    const start = await load("start", ALMA_ORIGIN + ALMA_PATHS.start);
    const startProblem = unavailable(start.page);
    if (startProblem) return startProblem;
    if (almaPageKind(start.root) === "logged-in") return { kind: "ok", passwordSent: false };
    const form = readAlmaLoginForm(start.root, start.page.url);
    if (!form) return unclear("login-form");
    const password = await credentials.readPassword();
    if (!password) return { kind: "missing-credentials" };
    const fields: FormField[] = [...form.fields, ["asdf", username], ["fdsa", password], ["submit", ""]];
    passwordSent = true;
    let answer = await load("password", form.action, fields);
    const location = answer.page.headers.location;
    if (REDIRECTS.has(answer.page.status) && location) {
      const next = resolveUrl(location, answer.page.url);
      if (!next || !session.isAllowed(next)) return unclear("blocked-host");
      answer = await load("password", next);
    }
    const problem = unavailable(answer.page);
    if (problem) return problem;
    if (almaPageKind(answer.root) === "logged-in") return { kind: "ok", passwordSent: true };
    const failure = classifyAlmaLoginFailure(answer.root);
    if (failure === "rejected") return { kind: "rejected" };
    if (failure === "mfa" || failure === "consent") return { kind: "interactive", reason: failure };
    if (failure === "maintenance")
      return {
        kind: "unavailable",
        passwordSent,
        step,
        status: answer.page.status,
        error: null,
        trace: trace.toString(),
      };
    return unclear(`${failure};${almaSignature(answer.root)}`);
  } catch (error) {
    if (!isUniError(error)) throw error;
    if (error.kind === "blocked-host") return unclear("blocked-host");
    return {
      kind: "unavailable",
      passwordSent,
      step,
      status: error.status,
      error: error.kind,
      trace: trace.toString(),
    };
  }
}

export type AlmaResult<T> = Read<T> | LoginFailed | Unavailable;

/** A logged-in request inside a run: a GET, or with `form` the page's own form. */
type AlmaFetch = (
  url: string,
  form?: readonly FormField[],
) => Promise<{ kind: "page"; page: Page; root: ElementNode } | Unavailable>;

/** Runs work one after the other, in order. */
export type RunQueue = <T>(work: () => Promise<T>) => Promise<T>;

export function createRunQueue(): RunQueue {
  let tail: Promise<unknown> = Promise.resolve();
  return (work) => {
    const result = tail.then(work);
    tail = result.catch(() => undefined);
    return result;
  };
}

export interface AlmaDeps {
  session: Session;
  /** Runs Alma's login through the policy (`attemptLogin`). */
  logIn: (session: Session, signal: AbortSignalLike | null) => Promise<LoginAttempt>;
  /** The app's one queue for Alma runs, shared by every `createAlma`. */
  runs: RunQueue;
}

export interface Alma {
  /** Logs in, reads the timetable feed link from the page "Stundenplan", logs out. */
  timetableFeedUrl(signal?: AbortSignalLike | null): Promise<AlmaResult<string>>;
  /** Logs in, reads the page "Belegungen", logs out. */
  enrollments(signal?: AbortSignalLike | null): Promise<AlmaResult<AlmaEnrollments>>;
  /** Logs in, reads the degrees from the page "Studienservice", opening their tab when Alma shows another one, logs out. */
  degrees(signal?: AbortSignalLike | null): Promise<AlmaResult<RecordedDegree[]>>;
}

export function createAlma(deps: AlmaDeps): Alma {
  const { session } = deps;

  async function runOnce<T>(
    work: (get: AlmaFetch) => Promise<AlmaResult<T>>,
    signal: AbortSignalLike | null,
  ): Promise<AlmaResult<T>> {
    const attempt = await deps.logIn(session, signal);
    if (!loggedIn(attempt)) return { kind: "login-failed", attempt };
    const get: AlmaFetch = async (url, form) => {
      const page = await session.fetchPage({ url, ...(form ? { form } : {}), signal });
      return (
        unavailableStatus(page.status, page.headers, ALMA_BRAKES) ?? { kind: "page", page, root: parseHtml(page.body) }
      );
    };
    try {
      return await work(get);
    } finally {
      try {
        await session.fetchPage({ url: ALMA_ORIGIN + ALMA_PATHS.logout });
      } catch {
        // The Alma session expires on its own.
      }
      await session.clearCookies();
    }
  }

  return {
    timetableFeedUrl(signal = null) {
      return deps.runs(() =>
        runOnce(async (get) => {
          const fetched = await get(ALMA_ORIGIN + ALMA_PATHS.timetable);
          if (fetched.kind !== "page") return fetched;
          if (fetched.page.status >= 400) return readFailed("unknown", `status=${fetched.page.status}`);
          return readTimetableFeedLink(fetched.root);
        }, signal),
      );
    },
    enrollments(signal = null) {
      return deps.runs(() =>
        runOnce(async (get) => {
          const fetched = await get(ALMA_ORIGIN + ALMA_PATHS.enrollments);
          if (fetched.kind !== "page") return fetched;
          if (fetched.page.status >= 400) return readFailed("unknown", `status=${fetched.page.status}`);
          return readEnrollments(fetched.root);
        }, signal),
      );
    },
    degrees(signal = null) {
      return deps.runs(() =>
        runOnce(async (get) => {
          let fetched = await get(ALMA_ORIGIN + ALMA_PATHS.studyService);
          if (fetched.kind !== "page") return fetched;
          const tab = showsDegrees(fetched.root) ? null : degreesTabRequest(fetched.root, fetched.page.url);
          if (tab) fetched = await get(tab.url, tab.form);
          if (fetched.kind !== "page") return fetched;
          if (fetched.page.status >= 400) return readFailed("unknown", `status=${fetched.page.status}`);
          return readDegrees(fetched.root);
        }, signal),
      );
    },
  };
}
