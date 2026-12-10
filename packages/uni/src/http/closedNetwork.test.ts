import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { almaPasswordLogin, createAlma, createRunQueue } from "../alma/session";
import { ALMA_ORIGIN, ALMA_PATHS, ILIAS_ORIGIN, ILIAS_PATHS, LIMITS, UNI_WEB_HOST } from "../config";
import { createIliasClient } from "../ilias/client";
import { attemptLogin, verifyCredentials, type LoginStateStore } from "../login/attempt";
import { fetchFeed } from "../login/feeds";
import { INITIAL_LOGIN_STATE, decideAttempt, type LoginState } from "../login/policy";
import { shibbolethPasswordLogin } from "../login/shibboleth";
import type { Credentials } from "../login/types";
import { createClosedNetwork, probedSessions, type Place } from "./closedNetwork";
import { routes } from "./fakeTransport";

/**
 * Every way the app reads ILIAS or Alma, outside the university network without eduVPN (both time out without an answer, the
 * website answers): each ends as `vpn-required` after one wait, with one probe, nothing retried, no login locked or paused.
 * Offline (the website silent too), the same paths keep their timeout.
 */
const ILIAS_HOST = "ovidius.uni-tuebingen.de";
const ALMA_HOST = "alma.uni-tuebingen.de";
const NOW = Date.UTC(2026, 10, 21, 13, 0);
const WAIT = LIMITS.pageTimeoutMs + LIMITS.probeTimeoutMs;

function world(place: Place = "outside", { contact = true } = {}) {
  const network = createClosedNetwork(
    routes({ [`GET ${UNI_WEB_HOST}/robots.txt`]: { status: 200, body: "User-agent: *\n" }, [`GET ${ILIAS_HOST}/ilias.php`]: { status: 200, body: "<html></html>" } }),
    place,
  );
  // The fake timers' time: an answer stays fresh for five minutes of it.
  const clock = { now: () => Date.now() };
  const sessions = probedSessions(network, clock, { contact });
  let state: LoginState = INITIAL_LOGIN_STATE;
  const store: LoginStateStore = { load: async () => state, save: async (next) => void (state = next) };
  const reads = { password: 0 };
  const credentials: Credentials = { username: "zxabc01", readPassword: async () => (reads.password++, "invented-pw") };
  const iliasLogin = shibbolethPasswordLogin(credentials);
  const client = createIliasClient({
    session: sessions.ilias,
    logIn: (session) => attemptLogin({ login: iliasLogin, session, store, clock, trigger: "background" }),
    today: () => "2026-11-21",
  });
  const alma = createAlma({
    session: sessions.alma,
    logIn: (session) => attemptLogin({ login: almaPasswordLogin(credentials), session, store, clock, trigger: "background" }),
    runs: createRunQueue(),
  });
  return { network, clock, store, state: () => state, reads, iliasLogin, client, alma, sessions };
}

/** Settles `promise` after the fake time passed the page limit and the probe's. */
async function waited<T>(promise: Promise<T>): Promise<{ value?: T; error?: unknown }> {
  const settled = promise.then((value) => ({ value }), (error: unknown) => ({ error }));
  await vi.advanceTimersByTimeAsync(WAIT);
  return settled;
}

const noAnswer = (error: "vpn-required" | "timeout") => ({ kind: "unavailable", passwordSent: false, step: "start", status: null, error, trace: "-" });

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("outside the university network", () => {
  it("an ILIAS read (the sync's memberships and folders, the calendar link) throws vpn-required after one request", async () => {
    const w = world();
    expect((await waited(w.client.memberships())).error).toMatchObject({ kind: "vpn-required", host: ILIAS_HOST });
    expect((await waited(w.client.container({ refId: "1100", type: "fold" }))).error).toMatchObject({ kind: "vpn-required" });
    expect((await waited(w.client.calendarFeedUrl())).error).toMatchObject({ kind: "vpn-required" });
    // One request each, no login (the page never came), one probe for all three.
    expect([w.network.count(ILIAS_HOST), w.network.count(UNI_WEB_HOST), w.reads.password]).toEqual([3, 1, 0]);
  });

  it("a feed (the ILIAS calendar, the Alma timetable) throws vpn-required", async () => {
    const w = world();
    const ilias = await waited(fetchFeed(w.sessions.ilias, `${ILIAS_ORIGIN}${ILIAS_PATHS.calendarFeed}?client_id=x&token=invented`));
    const alma = await waited(fetchFeed(w.sessions.alma, `${ALMA_ORIGIN}${ALMA_PATHS.timetableFeed}?user=invented`));
    expect([ilias.error, alma.error]).toMatchObject([{ kind: "vpn-required" }, { kind: "vpn-required" }]);
  });

  it("an Alma run (Belegungen, the timetable link) ends at its login as vpn-required, without a logout request", async () => {
    const w = world();
    expect((await waited(w.alma.enrollments())).value).toEqual({ kind: "login-failed", attempt: { kind: "done", outcome: noAnswer("vpn-required") } });
    expect((await waited(w.alma.timetableFeedUrl())).value).toMatchObject({ kind: "login-failed" });
    expect([w.network.count(ALMA_HOST), w.reads.password, w.state()]).toEqual([2, 0, INITIAL_LOGIN_STATE]);
  });

  it("the Uni-Login times out at ILIAS's start: no password read, nothing locked or paused, the eduVPN kind", async () => {
    const w = world();
    const attempt = await waited(attemptLogin({ login: w.iliasLogin, session: w.sessions.ilias, store: w.store, clock: w.clock, trigger: "background" }));
    expect(attempt.value).toEqual({ kind: "done", outcome: noAnswer("vpn-required") });
    // Entering the credentials again (the sheet's "Verbinden") ends the same way and stores no state that would hold back the next try.
    const verified = await waited(verifyCredentials({ login: w.iliasLogin, session: w.sessions.ilias, store: w.store, clock: w.clock }));
    expect(verified.value).toEqual({ kind: "done", outcome: noAnswer("vpn-required") });
    expect([w.reads.password, w.state()]).toEqual([0, INITIAL_LOGIN_STATE]);
    expect(decideAttempt(w.state(), "ilias", "background", NOW)).toEqual({ allowed: true });
    expect(decideAttempt(w.state(), "alma", "background", NOW)).toEqual({ allowed: true });
  });

  it("asks the website once for all of it: one probe, no retry of any request", async () => {
    const w = world();
    await waited(w.alma.timetableFeedUrl());
    await waited(w.client.calendarFeedUrl());
    await waited(w.alma.enrollments());
    await waited(w.client.memberships());
    expect([w.network.count(ALMA_HOST), w.network.count(ILIAS_HOST), w.network.count(UNI_WEB_HOST)]).toEqual([2, 2, 1]);
  });
});

describe("offline", () => {
  it("keeps the timeout on every path, and the login stays as it was", async () => {
    const w = world("offline");
    expect((await waited(w.client.memberships())).error).toMatchObject({ kind: "timeout", status: null });
    expect((await waited(fetchFeed(w.sessions.alma, `${ALMA_ORIGIN}${ALMA_PATHS.timetableFeed}`))).error).toMatchObject({ kind: "timeout" });
    expect((await waited(w.alma.enrollments())).value).toEqual({ kind: "login-failed", attempt: { kind: "done", outcome: noAnswer("timeout") } });
    const attempt = await waited(attemptLogin({ login: w.iliasLogin, session: w.sessions.ilias, store: w.store, clock: w.clock, trigger: "background" }));
    expect(attempt.value).toEqual({ kind: "done", outcome: noAnswer("timeout") });
    expect(w.state()).toEqual(INITIAL_LOGIN_STATE);
    // Each timeout asked the website, which never answered: a failed probe isn't reused.
    expect(w.network.count(UNI_WEB_HOST)).toBe(4);
  });
});

/** When `promise` settled, in fake ms from now, within `ms`; null when it hadn't. */
async function settledAt(promise: Promise<unknown>, ms: number): Promise<number | null> {
  const start = Date.now();
  let at: number | null = null;
  void promise.then(() => (at = Date.now() - start), () => (at = Date.now() - start));
  await vi.advanceTimersByTimeAsync(ms);
  return at;
}

describe("how long a request waits for a host that doesn't answer", () => {
  it("outside: 15 s for a host not heard from lately, then the probe's answer (vpn-required)", async () => {
    const w = world();
    const read = w.client.memberships();
    expect(await settledAt(read, LIMITS.firstAnswerTimeoutMs - 1)).toBeNull();
    expect(await settledAt(read, 1)).toBe(1);
    await expect(read).rejects.toMatchObject({ kind: "vpn-required", host: ILIAS_HOST });
    // The Alma feed and Alma's login the same: each the first request to its host.
    expect(await settledAt(fetchFeed(w.sessions.alma, `${ALMA_ORIGIN}${ALMA_PATHS.timetableFeed}?user=invented`).catch(() => null), LIMITS.firstAnswerTimeoutMs)).toBe(LIMITS.firstAnswerTimeoutMs);
    const enrollments = w.alma.enrollments();
    expect(await settledAt(enrollments, LIMITS.firstAnswerTimeoutMs)).toBe(LIMITS.firstAnswerTimeoutMs);
    expect((await enrollments)).toEqual({ kind: "login-failed", attempt: { kind: "done", outcome: noAnswer("vpn-required") } });
  });

  it("gives a host that answered within five minutes the whole minute (a slow ILIAS, not a closed one)", async () => {
    const w = world("campus");
    await w.sessions.ilias.fetchPage({ url: `${ILIAS_ORIGIN}/ilias.php` });
    w.network.place = "outside";
    const page = w.sessions.ilias.fetchPage({ url: `${ILIAS_ORIGIN}/ilias.php` });
    expect(await settledAt(page.catch(() => null), LIMITS.pageTimeoutMs - 1)).toBeNull();
    expect(await settledAt(page.catch(() => null), 1)).toBe(1);
    // Five minutes after that answer the short wait is back.
    await vi.advanceTimersByTimeAsync(LIMITS.contactFreshMs);
    expect(await settledAt(w.sessions.ilias.fetchPage({ url: `${ILIAS_ORIGIN}/ilias.php` }).catch(() => null), LIMITS.firstAnswerTimeoutMs)).toBe(LIMITS.firstAnswerTimeoutMs);
  });

  it("a host that sent its head and then no body had answered: the whole minute, a timeout with its status, never vpn-required", async () => {
    const w = world("campus");
    w.network.slow.add(ILIAS_HOST);
    const page = w.sessions.ilias.fetchPage({ url: `${ILIAS_ORIGIN}/ilias.php` });
    expect(await settledAt(page.catch(() => null), LIMITS.pageTimeoutMs)).toBe(LIMITS.pageTimeoutMs);
    await expect(page).rejects.toMatchObject({ kind: "timeout", status: 200 });
    expect(w.sessions.contact?.answerLimitMs(ILIAS_HOST, LIMITS.pageTimeoutMs)).toBe(LIMITS.pageTimeoutMs);
  });

  it("offline: the first answer's 15 s and the probe's 10 s, then the timeout; the login neither locked nor paused", async () => {
    const w = world("offline");
    const attempt = attemptLogin({ login: w.iliasLogin, session: w.sessions.ilias, store: w.store, clock: w.clock, trigger: "user" });
    expect(await settledAt(attempt, LIMITS.firstAnswerTimeoutMs + LIMITS.probeTimeoutMs)).toBe(LIMITS.firstAnswerTimeoutMs + LIMITS.probeTimeoutMs);
    expect(await attempt).toEqual({ kind: "done", outcome: noAnswer("timeout") });
    expect([w.reads.password, w.state()]).toEqual([0, INITIAL_LOGIN_STATE]);
    expect(decideAttempt(w.state(), "ilias", "background", Date.now())).toEqual({ allowed: true });
  });

  it("without the hosts' answers (the canary's sessions) a page waits its whole minute", async () => {
    const w = world("outside", { contact: false });
    const read = w.client.memberships();
    expect(await settledAt(read.catch(() => null), LIMITS.pageTimeoutMs - 1)).toBeNull();
    expect(await settledAt(read.catch(() => null), 1)).toBe(1);
    await expect(read).rejects.toMatchObject({ kind: "vpn-required" });
  });
});
