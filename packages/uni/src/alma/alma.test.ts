import { describe, expect, it } from "vitest";
import consent from "../../fixtures/alma/consent.html?raw";
import enrollments from "../../fixtures/alma/enrollments-empty.html?raw";
import rejectedPage from "../../fixtures/alma/login-rejected.html?raw";
import maintenance from "../../fixtures/alma/maintenance.html?raw";
import mfa from "../../fixtures/alma/mfa.html?raw";
import anonymous from "../../fixtures/alma/start-anonymous.html?raw";
import loggedIn from "../../fixtures/alma/start-logged-in.html?raw";
import timetable from "../../fixtures/alma/timetable.html?raw";
import { ALMA_PATHS } from "../config";
import { parseHtml } from "../html/tree";
import { decodeForm, fakeSession, html, redirect, type FakeReply, type SentRequest } from "../http/fakeTransport";
import type { Session } from "../http/session";
import type { AbortSignalLike } from "../http/transport";
import { hostOf, parseUrl } from "../http/url";
import { attemptLogin, type LoginStateStore } from "../login/attempt";
import { INITIAL_LOGIN_STATE, type LoginState } from "../login/policy";
import { almaPageKind, classifyAlmaLoginFailure, readAlmaLoginForm } from "./pages";
import { almaPasswordLogin, createAlma, createRunQueue } from "./session";
import { isAlmaTimetableFeedUrl, readTimetableFeedLink } from "./timetable";

const A = "https://alma.uni-tuebingen.de";
const START = `${A}${ALMA_PATHS.start}`;
const USER = "zxabc01";
const SECRET = "Kw-Alma/9 ü&x";
const LINK =
  "https://alma.uni-tuebingen.de:443/alma/pages/cm/exa/timetable/individualTimetableCalendarExport.faces" +
  "?user=00000000-0000-4000-8000-00000000e1a7&hash=0123456789abcdef0123456789abcdef&termgroup=";

describe("Alma pages", () => {
  it("knows logged in only by the logout link, despite the hidden timeout form", () => {
    expect(almaPageKind(parseHtml(anonymous))).toBe("login");
    expect(almaPageKind(parseHtml(loggedIn))).toBe("logged-in");
    expect(almaPageKind(parseHtml(loggedIn.split("category=auth.logout").join("category=auth.x")))).toBe("unknown");
    expect(almaPageKind(parseHtml(maintenance))).toBe("unknown");
  });

  it("reads the login form only when it points exactly at Alma's login", () => {
    const form = readAlmaLoginForm(parseHtml(anonymous), START);
    expect(form).toEqual({
      action: `${A}/alma/rds?state=user&type=1&category=auth.login`,
      fields: [
        ["userInfo", ""],
        ["ajax-token", "00000000-1111-4222-8333-444444444444"],
      ],
    });
    const OLD = "https://alma.uni-tuebingen.de:443/alma/rds?state=user&amp;type=1&amp;category=auth.login";
    const withAction = (action: string) => readAlmaLoginForm(parseHtml(anonymous.split(OLD).join(action)), START);
    for (const action of [
      "https://alma.uni-tuebingen.de.evil.example/alma/rds?category=auth.login",
      "http://alma.uni-tuebingen.de/alma/rds?category=auth.login",
      "https://alma.uni-tuebingen.de:8443/alma/rds?category=auth.login",
      "https://x@alma.uni-tuebingen.de/alma/rds?category=auth.login",
      "https://alma.uni-tuebingen.de/alma/anders?category=auth.login",
      "https://alma.uni-tuebingen.de/alma/rds?category=auth.logout",
      "//evil.example/alma/rds?category=auth.login",
    ]) {
      expect(withAction(action), action).toBeNull();
    }
    expect(withAction("/alma/rds?state=user&amp;type=1&amp;category=auth.login")?.action).toBe(
      `${A}/alma/rds?state=user&type=1&category=auth.login`,
    );
    expect(
      readAlmaLoginForm(
        parseHtml(anonymous.replace('method="post"\n      action="https', 'method="get"\n      action="https')),
        START,
      ),
    ).toBeNull();
    expect(readAlmaLoginForm(parseHtml(loggedIn), START)).toBeNull();
  });

  it("finds the login form by its fields where forms carry no id or name", () => {
    const bare = anonymous
      .replace('id="jsForm" name="jsForm" ', "")
      .replace('id="mobileLoginForm" name="mobileLoginForm" ', "");
    expect(readAlmaLoginForm(parseHtml(bare), START)?.action).toBe(
      `${A}/alma/rds?state=user&type=1&category=auth.login`,
    );
  });

  it("classifies failed logins; only the known message is a rejection", () => {
    expect(classifyAlmaLoginFailure(parseHtml(rejectedPage))).toBe("rejected");
    expect(
      classifyAlmaLoginFailure(
        parseHtml(rejectedPage.replace("Ihre Anmeldung war leider nicht erfolgreich.", "Etwas ist anders.")),
      ),
    ).toBe("unclear");
    expect(classifyAlmaLoginFailure(parseHtml(anonymous))).toBe("unclear");
    expect(classifyAlmaLoginFailure(parseHtml(mfa))).toBe("mfa");
    expect(classifyAlmaLoginFailure(parseHtml(consent))).toBe("consent");
    expect(classifyAlmaLoginFailure(parseHtml(maintenance))).toBe("maintenance");
    expect(classifyAlmaLoginFailure(parseHtml("<p>Irgendwas</p>"))).toBe("unknown");
  });

  it("reads exactly one timetable link; foreign, broken or two different links give unknown", () => {
    expect(readTimetableFeedLink(parseHtml(timetable))).toMatchObject({ kind: "ok", value: LINK });
    expect(readTimetableFeedLink(parseHtml(loggedIn)).kind).toBe("unknown");
    expect(readTimetableFeedLink(parseHtml(anonymous)).kind).toBe("login");
    const swap = (from: string, to: string) => readTimetableFeedLink(parseHtml(timetable.split(from).join(to))).kind;
    expect(swap("alma.uni-tuebingen.de:443/alma/pages/cm", "alma.example.org/alma/pages/cm")).toBe("unknown");
    expect(swap("alma.uni-tuebingen.de:443/alma/pages/cm", "alma.uni-tuebingen.de:8443/alma/pages/cm")).toBe("unknown");
    expect(swap("hash=0123456789abcdef0123456789abcdef", "hash=")).toBe("unknown");
    expect(
      readTimetableFeedLink(parseHtml(timetable.replace(/ data-page-permalink(-title)?="[^"]*"/g, ""))),
    ).toMatchObject({ value: LINK });
    expect(
      readTimetableFeedLink(parseHtml(timetable.replace(/(data-page-permalink=")([^"]*)hash=0123/, "$1$2hash=9999")))
        .kind,
    ).toBe("unknown");
    expect(isAlmaTimetableFeedUrl(LINK)).toBe(true);
  });
});

/** A scripted Alma: sessions by JSESSIONID cookie, login POST with redirect, logout, timetable flow. */
function almaServer(
  options: {
    password?: string;
    alreadyIn?: boolean;
    afterPost?: FakeReply;
    timetablePage?: string;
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
    return { status: 404, body: "" };
  };
  return { server, log };
}

function setup(options: Parameters<typeof almaServer>[0] = {}, initial: LoginState = INITIAL_LOGIN_STATE) {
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
const posts = (log: SentRequest[]) => log.filter((r) => r.method === "POST" && r.url.includes("auth.login"));
const logouts = (log: SentRequest[]) => log.filter((r) => r.url.includes("type=4&category=auth.logout"));

describe("Alma runs", () => {
  it("logs in, reads the timetable link, logs out and forgets the cookies", async () => {
    const { alma, log, transport } = setup();
    expect(await alma.timetableFeedUrl()).toMatchObject({ kind: "ok", value: LINK });
    const [post] = posts(log);
    expect([...decodeForm(post?.body ?? "").keys()]).toEqual(["userInfo", "ajax-token", "asdf", "fdsa", "submit"]);
    expect(post?.redirect).toBe("manual");
    expect(
      log
        .filter((r) => (r.body ?? "").includes(encodeURIComponent("Kw-Alma")))
        .map((r) => [r.method, parseUrl(r.url)?.path ?? ""]),
    ).toEqual([["POST", "/alma/rds"]]);
    expect(log.some((r) => r.method === "POST" && r.url.includes("individualTimetable"))).toBe(false);
    expect([logouts(log).length, transport.cleared]).toEqual([1, 1]);
  });

  it("reads the page Belegungen in a run of its own: login, one GET, logout", async () => {
    const { alma, log, transport } = setup();
    expect(await alma.enrollments()).toMatchObject({ kind: "ok", value: { kind: "none", semester: "WS 2026/27" } });
    expect(log.filter((r) => r.url.includes("enrollment")).map((r) => r.method)).toEqual(["GET"]);
    expect([posts(log).length, logouts(log).length, transport.cleared]).toEqual([1, 1, 1]);
  });

  it("reuses a session an interrupted run left behind, and still logs out", async () => {
    const { alma, log } = setup({ alreadyIn: true });
    expect((await alma.timetableFeedUrl()).kind).toBe("ok");
    expect([posts(log).length, logouts(log).length]).toEqual([0, 1]);
  });

  it("locks after a definite rejection: no second try, no logout", async () => {
    const { alma, log, store } = setup({ password: "anders" });
    expect(await alma.timetableFeedUrl()).toEqual({
      kind: "login-failed",
      attempt: { kind: "done", outcome: { kind: "rejected" } },
    });
    expect([posts(log).length, logouts(log).length, store.value.rejectedAt]).toEqual([1, 0, 5]);
    expect(await alma.timetableFeedUrl()).toEqual({
      kind: "login-failed",
      attempt: { kind: "refused", reason: "rejected" },
    });
    expect(posts(log)).toHaveLength(1);
  });

  it("routes unclear, MFA, consent and maintenance answers", async () => {
    const cases: [string, FakeReply, string][] = [
      ["form without message", html(anonymous), "unclear"],
      ["mfa", html(mfa), "interactive"],
      ["consent", html(consent), "interactive"],
      ["maintenance", html(maintenance), "unavailable"],
    ];
    for (const [label, afterPost, kind] of cases) {
      const { alma, log } = setup({ afterPost });
      const result = await alma.timetableFeedUrl();
      expect(
        result.kind === "login-failed" && result.attempt.kind === "done" ? result.attempt.outcome.kind : result.kind,
        label,
      ).toBe(kind);
      expect(posts(log), label).toHaveLength(1);
    }
  });

  it("sends nothing to a foreign form target or redirect", async () => {
    const foreignForm = anonymous
      .split("https://alma.uni-tuebingen.de:443/alma/rds")
      .join("https://alma.example.org/alma/rds");
    const form = setup({ startReply: html(foreignForm) });
    expect((await form.alma.timetableFeedUrl()).kind).toBe("login-failed");
    expect(form.log.filter((r) => r.method === "POST")).toHaveLength(0);
    const hop = setup({ afterPost: redirect("https://alma.example.org/stehlen", 307) });
    expect((await hop.alma.timetableFeedUrl()).kind).toBe("login-failed");
    expect(hop.log.filter((r) => hostOf(r.url) !== "alma.uni-tuebingen.de")).toHaveLength(0);
  });

  it("stops on 403 and 429 as unavailable", async () => {
    for (const status of [403, 429]) {
      const { alma, log } = setup({ startReply: { status, headers: { "retry-after": "600" }, body: "" } });
      const result = await alma.timetableFeedUrl();
      expect(
        result.kind === "login-failed" && result.attempt.kind === "done" ? result.attempt.outcome : null,
      ).toMatchObject({ kind: "unavailable", status });
      expect(posts(log)).toHaveLength(0);
    }
  });

  it("reports a missing link as unknown and logs out anyway", async () => {
    const { alma, log } = setup({ timetablePage: loggedIn });
    expect((await alma.timetableFeedUrl()).kind).toBe("unknown");
    expect(logouts(log)).toHaveLength(1);
  });

  it("never overlaps two runs, also of two Almas: the second logs in after the first logged out", async () => {
    const { alma, other, log } = setup();
    const [first, second] = await Promise.all([alma.timetableFeedUrl(), other.timetableFeedUrl()]);
    expect([first.kind, second.kind]).toEqual(["ok", "ok"]);
    const marks = log
      .map((r) => (r.url.includes("auth.logout") ? "out" : r.method === "POST" ? "in" : ""))
      .filter(Boolean);
    expect(marks).toEqual(["in", "out", "in", "out"]);
  });
});
