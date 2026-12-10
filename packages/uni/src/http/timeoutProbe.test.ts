import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ALMA_ORIGIN, ILIAS_ORIGIN, ILIAS_PATHS, LIMITS, UNI_WEB_HOST, UNI_WEB_PROBE_URL } from "../config";
import { UniError } from "../errors";
import { createClosedNetwork, probedSessions, type ClosedNetwork } from "./closedNetwork";
import { html, routes, type FakeReply, type FakeServer } from "./fakeTransport";
import { createSession } from "./session";
import { createTimeoutProbe, PROBE_REUSE_MS } from "./timeoutProbe";

const ILIAS_HOST = "ovidius.uni-tuebingen.de";
const ALMA_HOST = "alma.uni-tuebingen.de";
const robots: FakeReply = { status: 200, headers: { "content-type": "text/plain" }, body: "User-agent: *\n" };
const site: FakeServer = routes({ [`GET ${UNI_WEB_HOST}/robots.txt`]: robots });

function testClock() {
  const clock = { t: 0, now: () => clock.t };
  return clock;
}

/** Settles `promise` while the fake time runs on; `ms` past the limits it waits for. */
async function after<T>(promise: Promise<T>, ms: number): Promise<{ value?: T; error?: unknown }> {
  const settled = promise.then((value) => ({ value }), (error: unknown) => ({ error }));
  await vi.advanceTimersByTimeAsync(ms);
  return settled;
}

const kindOf = (result: { error?: unknown }) => (result.error instanceof UniError ? result.error.kind : result.error);

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("createTimeoutProbe", () => {
  it("asks the website with one cookieless GET on its own allowlist, and reuses an answer for five minutes", async () => {
    // An ILIAS answer leaves a cookie for the whole university domain; the probe must not carry it, nor keep the site's own.
    const server = routes({
      [`GET ${ILIAS_HOST}/ilias.php`]: html("ok", { setCookies: ["shared=1; Domain=uni-tuebingen.de; Path=/"] }),
      [`GET ${UNI_WEB_HOST}/robots.txt`]: { ...robots, setCookies: ["site=1; Path=/"] },
    });
    const network = createClosedNetwork(server, "campus");
    const clock = testClock();
    const { ilias, probe } = probedSessions(network, clock);
    await ilias.fetchPage({ url: `${ILIAS_ORIGIN}/ilias.php` });

    expect(await probe.websiteAnswers()).toBe(true);
    const [, asked] = network.sent;
    expect(asked).toMatchObject({ url: UNI_WEB_PROBE_URL, method: "GET", body: null, cookies: "" });

    clock.t += PROBE_REUSE_MS - 1;
    expect(await probe.websiteAnswers()).toBe(true);
    expect(network.count(UNI_WEB_HOST)).toBe(1);

    clock.t += 1;
    expect(await probe.websiteAnswers()).toBe(true);
    expect(network.count(UNI_WEB_HOST)).toBe(2);
    expect(network.sent.at(-1)?.cookies).toBe("");
    // ILIAS keeps its cookie: the probe forgets nothing of another service.
    await ilias.fetchPage({ url: `${ILIAS_ORIGIN}/ilias.php` });
    expect(network.sent.at(-1)?.cookies).toBe("shared=1");
  });

  it("shares one probe between timeouts that come together, gives up after its own 10 s and asks again next time", async () => {
    const network = createClosedNetwork(site, "offline");
    const { probe } = probedSessions(network, testClock());
    const both = Promise.all([probe.websiteAnswers(), probe.websiteAnswers()]);
    await vi.advanceTimersByTimeAsync(LIMITS.probeTimeoutMs - 1);
    expect(network.count(UNI_WEB_HOST)).toBe(1);
    const answers = await after(both, 1);
    expect(answers.value).toEqual([false, false]);
    // A failed probe is not reused.
    await after(probe.websiteAnswers(), LIMITS.probeTimeoutMs);
    expect(network.count(UNI_WEB_HOST)).toBe(2);
  });

  it("counts any status, and a body too large to read, as an answer", async () => {
    for (const reply of [{ status: 404, body: "" }, { status: 503, body: "" }, { status: 200, body: "x".repeat(LIMITS.probeMaxBytes + 1) }]) {
      const network = createClosedNetwork(routes({ [`GET ${UNI_WEB_HOST}/robots.txt`]: reply }));
      expect(await probedSessions(network, testClock()).probe.websiteAnswers(), String(reply.status)).toBe(true);
    }
  });

  it("follows no redirect: the website's answer is the 3xx itself", async () => {
    const network = createClosedNetwork(routes({ [`GET ${UNI_WEB_HOST}/robots.txt`]: { status: 301, headers: { location: "https://example.org/" } } }));
    expect(await probedSessions(network, testClock()).probe.websiteAnswers()).toBe(true);
    expect(network.sent.map((request) => request.url)).toEqual([UNI_WEB_PROBE_URL]);
  });

  it("needs a session of the university's website (`uni-web`), which reaches no other host", async () => {
    const network = createClosedNetwork(site);
    const { ilias, uniWeb } = probedSessions(network, testClock());
    expect(() => createTimeoutProbe({ session: ilias, clock: testClock() })).toThrow();
    await expect(uniWeb.fetchPage({ url: `${ILIAS_ORIGIN}/ilias.php` })).rejects.toMatchObject({ kind: "blocked-host" });
    expect(network.sent).toHaveLength(0);
  });
});

describe("a session with the probe", () => {
  function closed(place: "outside" | "offline" | "campus" = "outside"): { network: ClosedNetwork } & ReturnType<typeof probedSessions> {
    const network = createClosedNetwork(routes({ [`GET ${UNI_WEB_HOST}/robots.txt`]: robots, [`GET ${ILIAS_HOST}/ilias.php`]: html("ok") }), place);
    return { network, ...probedSessions(network, testClock()) };
  }

  it("turns an ILIAS page that never answers into vpn-required after the first answer's 15 s, when the website answers", async () => {
    const { network, ilias } = closed();
    const pending = ilias.fetchPage({ url: `${ILIAS_ORIGIN}${ILIAS_PATHS.memberships}` }).then(() => null, (error: unknown) => error);
    await vi.advanceTimersByTimeAsync(LIMITS.firstAnswerTimeoutMs - 1);
    expect(network.count(UNI_WEB_HOST)).toBe(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(await pending).toMatchObject({ kind: "vpn-required", host: ILIAS_HOST });
    expect(network.count(UNI_WEB_HOST)).toBe(1);
  });

  it("does the same for Alma", async () => {
    const { alma } = closed();
    expect(kindOf(await after(alma.fetchPage({ url: `${ALMA_ORIGIN}/alma/pages/cs/sys/portal/hisinoneStartPage.faces` }), LIMITS.pageTimeoutMs))).toBe("vpn-required");
  });

  it("keeps the timeout when the website is silent too: offline", async () => {
    const { network, ilias } = closed("offline");
    const result = await after(ilias.fetchPage({ url: `${ILIAS_ORIGIN}/ilias.php` }), LIMITS.pageTimeoutMs + LIMITS.probeTimeoutMs);
    expect(result.error).toMatchObject({ kind: "timeout", host: ILIAS_HOST, status: null });
    expect(network.count(UNI_WEB_HOST)).toBe(1);
  });

  it("never asks after an answer, a failed connection or an abort", async () => {
    const answered = closed("campus");
    expect((await answered.ilias.fetchPage({ url: `${ILIAS_ORIGIN}/ilias.php` })).body).toBe("ok");

    // ILIAS sent its head, then the body never came: slow, not closed.
    const slow = closed("campus");
    slow.network.slow.add(ILIAS_HOST);
    const late = await after(slow.ilias.fetchPage({ url: `${ILIAS_ORIGIN}/ilias.php` }), LIMITS.pageTimeoutMs);
    expect(late.error).toMatchObject({ kind: "timeout", status: 200 });

    // The connection fails at once (a network error, as offline on the device).
    const refusedNetwork = createClosedNetwork(() => {
      throw new TypeError("Network request failed");
    }, "campus");
    const refused = { network: refusedNetwork, ...probedSessions(refusedNetwork, testClock()) };
    expect(kindOf(await after(refused.ilias.fetchPage({ url: `${ILIAS_ORIGIN}/ilias.php` }), 0))).toBe("network");

    const stopped = closed();
    const abort = { aborted: false, listeners: [] as (() => void)[], addEventListener(_: "abort", listener: () => void) { this.listeners.push(listener); }, removeEventListener: () => undefined };
    const pending = after(stopped.ilias.fetchPage({ url: `${ILIAS_ORIGIN}/ilias.php`, signal: abort }), 1000);
    await vi.advanceTimersByTimeAsync(500);
    abort.aborted = true;
    abort.listeners.forEach((listener) => listener());
    expect(kindOf(await pending)).toBe("aborted");

    for (const { network } of [answered, slow, refused, stopped]) expect(network.count(UNI_WEB_HOST)).toBe(0);
  });

  it("ends as aborted at once when the caller gives up during the probe; the probe still answers the others", async () => {
    // The website answers only when the test says so, so the probe is still running when the caller aborts.
    let answer = () => undefined as void;
    const slowSite: FakeServer = () => new Promise<FakeReply>((resolve) => (answer = () => resolve(robots)));
    const network = createClosedNetwork(slowSite);
    const { ilias } = probedSessions(network, testClock());
    const listeners = new Set<() => void>();
    const signal = { aborted: false, addEventListener: (_: "abort", listener: () => void) => void listeners.add(listener), removeEventListener: (_: "abort", listener: () => void) => void listeners.delete(listener) };
    let stopped: unknown = "pending";
    let other: unknown = "pending";
    void ilias.fetchPage({ url: `${ILIAS_ORIGIN}/ilias.php`, signal }).then(() => (stopped = "answered"), (error: unknown) => (stopped = error));
    void ilias.fetchPage({ url: `${ILIAS_ORIGIN}/ilias.php` }).then(() => (other = "answered"), (error: unknown) => (other = error));
    // Past the first answer's limit and into the probe's own 10 s.
    await vi.advanceTimersByTimeAsync(LIMITS.firstAnswerTimeoutMs + 1_000);
    expect([network.count(UNI_WEB_HOST), stopped, other]).toEqual([1, "pending", "pending"]);

    signal.aborted = true;
    listeners.forEach((listener) => listener());
    await vi.advanceTimersByTimeAsync(0);
    expect(stopped).toMatchObject({ kind: "aborted", host: ILIAS_HOST });
    expect(other).toBe("pending");

    answer();
    await vi.advanceTimersByTimeAsync(0);
    expect(other).toMatchObject({ kind: "vpn-required", host: ILIAS_HOST });
    expect(network.count(UNI_WEB_HOST)).toBe(1);
    // The aborted caller stopped listening.
    expect(listeners.size).toBe(0);
  });

  it("ends a download without any answer after the page limit, not the file limit", async () => {
    const { ilias } = closed();
    const result = await after(ilias.download({ url: `${ILIAS_ORIGIN}/goto.php/file/1101/download`, destination: "tmp/1", maxBytes: 1000 }), LIMITS.pageTimeoutMs);
    expect(kindOf(result)).toBe("vpn-required");
  });

  it("probes once for timeouts within five minutes: no retry, no second probe", async () => {
    const { network, ilias, alma } = closed();
    await after(ilias.fetchPage({ url: `${ILIAS_ORIGIN}/ilias.php` }), LIMITS.pageTimeoutMs);
    await after(alma.fetchPage({ url: `${ALMA_ORIGIN}/alma/x` }), LIMITS.pageTimeoutMs);
    expect([network.count(ILIAS_HOST), network.count(ALMA_HOST), network.count(UNI_WEB_HOST)]).toEqual([1, 1, 1]);
  });

  it("works on campus without a probe", async () => {
    const { network, ilias } = closed("campus");
    await ilias.fetchPage({ url: `${ILIAS_ORIGIN}/ilias.php` });
    expect(network.count(UNI_WEB_HOST)).toBe(0);
  });

  it("is a plain timeout in a session without a probe (the mensa, the canary)", async () => {
    const network = createClosedNetwork(site);
    const plain = createSession({ service: "ilias", transport: network.transport, throttle: { acquire: async () => () => undefined }, userAgent: "test" });
    expect(kindOf(await after(plain.fetchPage({ url: `${ILIAS_ORIGIN}/ilias.php` }), LIMITS.pageTimeoutMs))).toBe("timeout");
    expect(network.count(UNI_WEB_HOST)).toBe(0);
  });
});
