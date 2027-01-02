/** A scripted Alma for the tests of its runs: its fixture pages behind a login, each answer replaceable. */
import degreesPage from "../../fixtures/alma/degrees.html?raw";
import enrollments from "../../fixtures/alma/enrollments-empty.html?raw";
import rejectedPage from "../../fixtures/alma/login-rejected.html?raw";
import anonymous from "../../fixtures/alma/start-anonymous.html?raw";
import loggedIn from "../../fixtures/alma/start-logged-in.html?raw";
import studyService from "../../fixtures/alma/study-service.html?raw";
import timetable from "../../fixtures/alma/timetable.html?raw";
import { ALMA_PATHS } from "../config";
import { decodeForm, fakeSession, html, redirect, type FakeReply, type SentRequest } from "../http/fakeTransport";
import type { Session } from "../http/session";
import type { AbortSignalLike } from "../http/transport";
import { parseUrl } from "../http/url";
import { attemptLogin, type LoginStateStore } from "../login/attempt";
import { INITIAL_LOGIN_STATE, type LoginState } from "../login/policy";
import { almaPasswordLogin, createAlma, createRunQueue } from "./session";

const USER = "zxabc01";
const SECRET = "Kw-Alma/9 ü&x";
export const STUDY_PATH = "/alma/pages/cm/stu/studyService/start.xhtml";

/** A scripted Alma: sessions by JSESSIONID cookie, login POST with redirect, logout, timetable flow. */
function almaServer(
  options: {
    password?: string;
    alreadyIn?: boolean;
    afterPost?: FakeReply;
    timetablePage?: string;
    /** What "Studienservice" opens with, and what its tab's button answers. */
    studyPage?: string;
    tabReply?: FakeReply;
    startReply?: FakeReply;
  } = {},
) {
  const sessions = new Map<string, boolean>();
  let next = 1;
  const log: SentRequest[] = [];
  const server = (request: SentRequest): FakeReply => {
    log.push(request);
    const path = parseUrl(request.url)?.path ?? "";
    const query = parseUrl(request.url)?.query ?? "";
    let id = /JSESSIONID=(\w+)/.exec(request.cookies)?.[1];
    const fresh = !id || !sessions.has(id);
    if (!id || !sessions.has(id)) {
      id = `S${next++}`;
      sessions.set(id, !!options.alreadyIn);
    }
    const cookie = fresh ? { setCookies: [`JSESSIONID=${id}; Path=/alma`] } : {};
    const isIn = sessions.get(id) === true;
    if (path === ALMA_PATHS.start) return options.startReply ?? html(isIn ? loggedIn : anonymous, cookie);
    if (path === "/alma/rds" && query.includes("auth.login") && request.method === "POST") {
      if (options.afterPost) return options.afterPost;
      const body = decodeForm(request.body ?? "");
      if (body.get("asdf") !== USER || body.get("fdsa") !== (options.password ?? SECRET)) return html(rejectedPage);
      sessions.delete(id);
      const newId = `S${next++}`;
      sessions.set(newId, true);
      return redirect("/alma/rds", 302, { setCookies: [`JSESSIONID=${newId}; Path=/alma`] });
    }
    if (path === "/alma/rds" && query.includes("auth.logout")) {
      sessions.set(id, false);
      return redirect(ALMA_PATHS.start);
    }
    if (path === "/alma/rds") return redirect(ALMA_PATHS.start);
    if (path === "/alma/pages/plan/individualTimetable.xhtml")
      return html(isIn ? (options.timetablePage ?? timetable) : anonymous);
    if (path === "/alma/pages/cm/exa/enrollment/info/start.xhtml") return html(isIn ? enrollments : anonymous);
    if (path === STUDY_PATH) {
      if (!isIn) return html(anonymous);
      if (request.method === "POST") return options.tabReply ?? redirect(`${STUDY_PATH}?_flowExecutionKey=e1s2`);
      return html(query.includes("e1s2") ? degreesPage : (options.studyPage ?? studyService));
    }
    return { status: 404, body: "" };
  };
  return { server, log };
}

/** An Alma over the scripted server, with the app's login policy and throttle-free session. */
export function fakeAlma(options: Parameters<typeof almaServer>[0] = {}, initial: LoginState = INITIAL_LOGIN_STATE) {
  const fake = almaServer(options);
  const { session, transport } = fakeSession(fake.server, "alma");
  const store: LoginStateStore & { value: LoginState } = {
    value: initial,
    load: async () => store.value,
    save: async (s) => {
      store.value = s;
    },
  };
  const login = almaPasswordLogin({ username: USER, readPassword: async () => SECRET });
  const logIn = (s: Session, signal: AbortSignalLike | null) =>
    attemptLogin({ login, session: s, store, clock: { now: () => 5 }, trigger: "background", signal });
  const runs = createRunQueue();
  const alma = createAlma({ session, logIn, runs });
  // A second Alma of another piece of work, on the same jar and the app's one queue.
  const other = createAlma({ session, logIn, runs });
  return { alma, other, log: fake.log, transport, store };
}
/** The login POSTs. */
export const posts = (log: SentRequest[]) => log.filter((r) => r.method === "POST" && r.url.includes("auth.login"));
export const logouts = (log: SentRequest[]) => log.filter((r) => r.url.includes("type=4&category=auth.logout"));
