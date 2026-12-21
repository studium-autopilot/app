import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ILIAS_HOST, ILIAS_ORIGIN, LIMITS, UNI_WEB_HOST, UNI_WEB_PROBE_URL } from "../config";
import { UniError } from "../errors";
import { createCookieJar } from "./cookieJar";
import { createFetchTransport, type FetchInit, type FetchResponseLike } from "./fetchTransport";
import { createHostContact } from "./hostContact";
import { createSession } from "./session";
import { createTimeoutProbe, PROBE_REUSE_MS } from "./timeoutProbe";
import { hostOf } from "./url";

const encoder = new (
  globalThis as unknown as { TextEncoder: new () => { encode(text: string): Uint8Array } }
).TextEncoder();
const silence = (init: FetchInit) =>
  new Promise<never>((_, reject) => init.signal.addEventListener("abort", () => reject(new Error("aborted"))));

function makeReply(body = "ok", setCookies: string[] = []): FetchResponseLike {
  const bytes = encoder.encode(body);
  return {
    status: 200,
    headers: { forEach: () => undefined, get: () => null, getSetCookie: () => setCookies },
    body: null,
    arrayBuffer: async () => bytes.slice().buffer as ArrayBuffer,
  };
}

function setup(place: "outside" | "offline" | "campus") {
  const sent: { url: string; cookie: string }[] = [];
  const clock = { t: 0, now: () => clock.t };
  const transport = createFetchTransport({
    fetch: async (url, init) => {
      sent.push({ url, cookie: init.headers.cookie ?? "" });
      const host = hostOf(url);
      if (place === "offline" || (place === "outside" && host === ILIAS_HOST)) return silence(init);
      return makeReply("ok", host === ILIAS_HOST ? ["shared=1; Domain=uni-tuebingen.de; Path=/"] : ["site=1; Path=/"]);
    },
    jar: createCookieJar(),
    clock,
    openWriter: async () => ({ write: async () => undefined, close: async () => undefined }),
  });
  const free = { acquire: async () => () => undefined };
  const uniWeb = createSession({ service: "uni-web", transport, throttle: free, userAgent: "test" });
  const probe = createTimeoutProbe({ session: uniWeb, clock });
  const ilias = createSession({
    service: "ilias",
    transport,
    throttle: free,
    userAgent: "test",
    probe,
    contact: createHostContact({ clock }),
  });
  return {
    sent,
    clock,
    ilias,
    uniWeb,
    probe,
    count: (host: string) => sent.filter((r) => hostOf(r.url) === host).length,
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("timeoutProbe", () => {
  it("probes uni-web cookieless on its own allowlist and reuses an answer for 5 min", async () => {
    const w = setup("campus");
    await w.ilias.fetchPage({ url: `${ILIAS_ORIGIN}/ilias.php` });
    expect(await w.probe.websiteAnswers()).toBe(true);
    expect(w.sent[1]).toEqual({ url: UNI_WEB_PROBE_URL, cookie: "" });
    w.clock.t += PROBE_REUSE_MS - 1;
    expect(await w.probe.websiteAnswers()).toBe(true);
    expect(w.count(UNI_WEB_HOST)).toBe(1);
    w.clock.t += 1;
    expect(await w.probe.websiteAnswers()).toBe(true);
    expect(w.count(UNI_WEB_HOST)).toBe(2);
    expect(() => createTimeoutProbe({ session: w.ilias, clock: w.clock })).toThrow();
    await expect(w.uniWeb.fetchPage({ url: `${ILIAS_ORIGIN}/ilias.php` })).rejects.toMatchObject({
      kind: "blocked-host",
    });
  });

  it("turns a silent ILIAS into vpn-required when uni-web answers, timeout when offline, no probe on campus", async () => {
    const outside = setup("outside");
    const err = outside.ilias.fetchPage({ url: `${ILIAS_ORIGIN}/ilias.php` }).catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(LIMITS.firstAnswerTimeoutMs);
    expect(await err).toMatchObject({ kind: "vpn-required", host: ILIAS_HOST });
    expect(outside.count(UNI_WEB_HOST)).toBe(1);

    const offline = setup("offline");
    const offErr = offline.ilias.fetchPage({ url: `${ILIAS_ORIGIN}/ilias.php` }).catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(LIMITS.firstAnswerTimeoutMs + LIMITS.probeTimeoutMs);
    expect(await offErr).toBeInstanceOf(UniError);
    expect(await offErr).toMatchObject({ kind: "timeout", host: ILIAS_HOST, status: null });

    const campus = setup("campus");
    expect((await campus.ilias.fetchPage({ url: `${ILIAS_ORIGIN}/ilias.php` })).body).toBe("ok");
    expect(campus.count(UNI_WEB_HOST)).toBe(0);
  });
});
