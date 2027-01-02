import { describe, expect, it } from "vitest";
import { ALMA_HOST, IDP_HOST, ILIAS_HOST } from "../config";
import { createCookieJar } from "./cookieJar";
import { createFetchTransport, type FetchLike } from "./fetchTransport";
import { ILIAS_SESSION_SECRET, createKeptSession, type SessionStore } from "./keptSession";
import type { TransportRequest } from "./transport";

const ILIAS = `https://${ILIAS_HOST}/ilias.php`;
const IDP = `https://${IDP_HOST}/idp/sso`;
const ALMA = `https://${ALMA_HOST}/alma/start`;

const request = (url: string): TransportRequest => ({
  url,
  method: "GET",
  headers: {},
  body: null,
  redirect: "manual",
  timeoutMs: 1000,
  maxBytes: 1000,
  signal: null,
});

/** A secret store that counts its writes and can refuse. */
function keychain(initial: string | null = null) {
  const state = { value: initial, writes: 0, refuses: false };
  const answer = <T>(run: () => T): Promise<T> =>
    state.refuses ? Promise.reject(new Error("locked")) : Promise.resolve(run());
  const store: SessionStore = {
    get: () => answer(() => state.value),
    set: (key, value) =>
      answer(() => {
        expect(key).toBe(ILIAS_SESSION_SECRET);
        state.value = value;
        state.writes++;
      }),
    delete: () => answer(() => void (state.value = null)),
  };
  return { state, store };
}

/** One start of the app: a new jar over the device's store. `answers` gives each URL's Set-Cookie line. */
function start(
  store: SessionStore,
  answers: Record<string, string> = {},
  before: () => Promise<void> = async () => {},
) {
  const sent: { url: string; cookie: string | null }[] = [];
  const fetch: FetchLike = async (url, init) => {
    sent.push({ url, cookie: init.headers.cookie ?? null });
    await before();
    const cookie = answers[url] ?? null;
    return {
      status: 200,
      headers: { forEach: () => undefined, get: (name) => (name === "set-cookie" ? cookie : null) },
      body: null,
      arrayBuffer: async () => new ArrayBuffer(0),
    };
  };
  const jar = createCookieJar();
  const clock = { now: () => 0 };
  const transport = createFetchTransport({
    fetch,
    jar,
    kept: createKeptSession({ jar, store, clock }),
    clock,
    openWriter: async () => ({ write: async () => undefined, close: async () => undefined }),
  });
  /** The cookie the next request to `url` carries. */
  const cookieFor = async (url: string) => {
    await transport.text(request(url));
    return sent.at(-1)?.cookie ?? null;
  };
  return { transport, cookieFor };
}

/** Lets the writes a request started reach the store. */
const settled = () =>
  new Promise<void>(
    (resolve) =>
      void Promise.resolve().then(() =>
        (globalThis as unknown as { setTimeout(run: () => void, ms: number): void }).setTimeout(resolve, 0),
      ),
  );

const LOGGED_IN = {
  [ILIAS]: "PHPSESSID=ilias-one; Path=/; Secure; HttpOnly",
  [IDP]: "shib_idp_session=idp-one; Path=/idp; Secure",
  [ALMA]: "JSESSIONID=alma-one; Path=/alma; Secure",
};

describe("the ILIAS session across starts", () => {
  it("goes on in the next start, with ILIAS's own cookies only: the IdP's and Alma's stay in memory", async () => {
    const { store, state } = keychain();
    const first = start(store, LOGGED_IN);
    for (const url of [ILIAS, IDP, ALMA]) await first.cookieFor(url);
    await settled();
    expect(state.value).toContain("ilias-one");
    expect(state.value).not.toMatch(/idp-one|alma-one/);

    const next = start(store);
    expect(await next.cookieFor(ILIAS)).toBe("PHPSESSID=ilias-one");
    expect(await next.cookieFor(IDP)).toBeNull();
    expect(await next.cookieFor(ALMA)).toBeNull();
  });

  it("keeps no cookie ILIAS sets for the university's whole domain", async () => {
    const { store, state } = keychain();
    await start(store, { [ILIAS]: "wide=1; Domain=uni-tuebingen.de; Path=/" }).cookieFor(ILIAS);
    await settled();
    expect(state.value).toBeNull();
  });

  it("is gone after clearing ILIAS's cookies, and stays after clearing Alma's", async () => {
    const { store, state } = keychain();
    const app = start(store, LOGGED_IN);
    await app.cookieFor(ILIAS);
    await app.transport.clearCookies([ALMA_HOST]);
    await settled();
    expect(state.value).toContain("ilias-one");
    await app.transport.clearCookies([ILIAS_HOST, IDP_HOST]);
    expect(state.value).toBeNull();
    // Also one an earlier run left, cleared before any request of this one.
    state.value = JSON.stringify([{ name: "PHPSESSID", value: "old", path: "/", expiresAt: null, secure: true }]);
    const later = start(store);
    await later.transport.clearCookies([ILIAS_HOST, IDP_HOST]);
    expect(state.value).toBeNull();
    expect(await later.cookieFor(ILIAS)).toBeNull();
  });

  it("doesn't come back with the answer to a request that was out when it was cleared", async () => {
    const { store, state } = keychain();
    let answer: () => void = () => undefined;
    const held = new Promise<void>((resolve) => (answer = resolve));
    const app = start(store, LOGGED_IN, () => held);
    const late = app.cookieFor(ILIAS);
    await settled();
    await app.transport.clearCookies([ILIAS_HOST, IDP_HOST]);
    answer();
    await late;
    await settled();
    expect(state.value).toBeNull();
    expect(await app.cookieFor(ILIAS)).toBeNull();
  });

  it("doesn't come back with a redirect followed after it was cleared, while another host's cookies still do", async () => {
    const { store, state } = keychain();
    let answer: () => void = () => undefined;
    const held = new Promise<void>((resolve) => (answer = resolve));
    const next = `https://${ILIAS_HOST}/next`;
    const jar = createCookieJar();
    const clock = { now: () => 0 };
    const answers: Record<string, { status: number; headers: Record<string, string> }> = {
      [ILIAS]: { status: 303, headers: { location: next } },
      [next]: { status: 303, headers: { location: ALMA, "set-cookie": LOGGED_IN[ILIAS] ?? "" } },
      [ALMA]: { status: 200, headers: { "set-cookie": LOGGED_IN[ALMA] ?? "" } },
    };
    const transport = createFetchTransport({
      fetch: async (url) => {
        if (url === ILIAS) await held;
        const { status, headers } = answers[url] ?? { status: 404, headers: {} };
        return {
          status,
          headers: { forEach: () => undefined, get: (name) => headers[name] ?? null },
          body: null,
          arrayBuffer: async () => new ArrayBuffer(0),
        };
      },
      jar,
      kept: createKeptSession({ jar, store, clock }),
      clock,
      openWriter: async () => ({ write: async () => undefined, close: async () => undefined }),
    });
    const late = transport.text({ ...request(ILIAS), redirect: "follow" });
    await settled();
    await transport.clearCookies([ILIAS_HOST, IDP_HOST]);
    answer();
    await late;
    await settled();
    expect(state.value).toBeNull();
    expect([jar.header(ILIAS, 0), jar.header(ALMA, 0)]).toEqual([null, "JSESSIONID=alma-one"]);
    // A request that begins after the clear logs in as ever.
    await transport.text(request(next));
    await settled();
    expect(state.value).toContain("ilias-one");
  });

  it("writes only when a cookie changed, not when an answer only moves its expiry", async () => {
    const { store, state } = keychain();
    const answers = { [ILIAS]: "PHPSESSID=a; Path=/; Max-Age=60" };
    const app = start(store, answers);
    for (let i = 0; i < 3; i++) await app.cookieFor(ILIAS);
    answers[ILIAS] = "PHPSESSID=a; Path=/; Max-Age=90";
    await app.cookieFor(ILIAS);
    await settled();
    expect(state.writes).toBe(1);
    answers[ILIAS] = "PHPSESSID=b; Path=/";
    await app.cookieFor(ILIAS);
    await settled();
    expect(state.writes).toBe(2);
  });

  it("costs a login at most: requests go out when the store refuses or holds something unreadable", async () => {
    const locked = keychain();
    locked.state.refuses = true;
    const app = start(locked.store, LOGGED_IN);
    expect(await app.cookieFor(ILIAS)).toBeNull();
    await settled();
    expect(await app.cookieFor(ILIAS)).toBe("PHPSESSID=ilias-one");
    // A sign-out that couldn't delete it says so; the next one can.
    await expect(app.transport.clearCookies([ILIAS_HOST])).rejects.toThrow("locked");
    locked.state.refuses = false;
    await expect(app.transport.clearCookies([ILIAS_HOST])).resolves.toBeUndefined();

    for (const damaged of ["{", "null", '[{"name":"PHPSESSID"},7]'])
      expect(await start(keychain(damaged).store).cookieFor(ILIAS), damaged).toBeNull();
  });
});
