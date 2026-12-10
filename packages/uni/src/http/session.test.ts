import { describe, expect, it } from "vitest";
import { LIMITS, THROTTLE } from "../config";
import { UniError } from "../errors";
import { createFakeTransport, html, redirect, routes, type FakeServer } from "./fakeTransport";
import { createHostContact } from "./hostContact";
import type { Transport } from "./transport";
import { createSession, retryAfterSeconds } from "./session";
import { createThrottle } from "./throttle";

const I = "https://ovidius.uni-tuebingen.de";
const P = "https://idp.uni-tuebingen.de";
const A = "https://alma.uni-tuebingen.de";

function testClock() {
  const clock = { t: 0, now: () => clock.t };
  const sleep = async (ms: number) => {
    await Promise.resolve();
    clock.t += ms;
  };
  return { clock, sleep };
}

function setup(server: FakeServer, service: "ilias" | "alma" = "ilias", finalUrl: "report" | "omit" = "report") {
  const transport = createFakeTransport(server, { finalUrl });
  const { clock, sleep } = testClock();
  const session = createSession({ service, transport, throttle: createThrottle(THROTTLE[service], { clock, sleep }), userAgent: "UA/1" });
  return { transport, session, clock };
}

const blocked = (error: unknown) => error instanceof UniError && error.kind === "blocked-host";

describe("createSession", () => {
  it("checks the request URL before anything goes out", async () => {
    const { transport, session } = setup(() => html("x"));
    for (const url of ["https://evil.example/", "http://ovidius.uni-tuebingen.de/", `${A}/alma/`, "/relativ"]) {
      await expect(session.fetchPage({ url }), url).rejects.toSatisfy(blocked);
    }
    expect(transport.sent).toHaveLength(0);
    expect(session.isAllowed(`${P}/idp/`)).toBe(true);
  });

  it("checks the final URL after the transport followed redirects", async () => {
    const { session, transport } = setup(routes({ [`GET ovidius.uni-tuebingen.de/a`]: redirect("https://evil.example/b") }));
    await expect(session.fetchPage({ url: `${I}/a` })).rejects.toSatisfy(blocked);
    // The hop elsewhere was never sent: its host saw neither the cookies nor the request.
    expect(transport.sent.map((sent) => sent.url)).toEqual([`${I}/a`]);
    const alma = setup(routes({ [`GET alma.uni-tuebingen.de/x`]: redirect(`${I}/ilias.php`) }), "alma");
    await expect(alma.session.fetchPage({ url: `${A}/x` })).rejects.toSatisfy(blocked);
  });

  it("refuses a transport that reports no final URL", async () => {
    const { session } = setup(() => html("x"), "ilias", "omit");
    await expect(session.fetchPage({ url: `${I}/x` })).rejects.toMatchObject({ kind: "protocol" });
  });

  it("posts forms, sets headers and never sends a Cookie header itself", async () => {
    const { transport, session } = setup(routes({
      [`POST ovidius.uni-tuebingen.de/Shibboleth.sso/SAML2/POST`]: redirect("/ilias.php?cmd=show", 302, { setCookies: ["s=1; Path=/"] }),
      [`GET ovidius.uni-tuebingen.de/ilias.php`]: html("Dashboard"),
    }));
    const page = await session.fetchPage({ url: `${I}/Shibboleth.sso/SAML2/POST`, form: [["SAMLResponse", "VEVT+/=="], ["RelayState", "c:1"]] });
    expect(page).toMatchObject({ status: 200, url: `${I}/ilias.php?cmd=show`, body: "Dashboard" });
    const [post, get] = transport.sent;
    expect(post).toMatchObject({ method: "POST", body: "SAMLResponse=VEVT%2B%2F%3D%3D&RelayState=c%3A1" });
    expect(post?.headers["content-type"]).toBe("application/x-www-form-urlencoded");
    expect(post?.headers["user-agent"]).toBe("UA/1");
    expect(post?.headers.cookie).toBeUndefined();
    expect(get).toMatchObject({ method: "GET", body: null, cookies: "s=1" });
  });

  it("returns a manual redirect with its Location", async () => {
    const { session } = setup(routes({ [`POST idp.uni-tuebingen.de/idp/x`]: redirect("/idp/y", 307) }));
    const page = await session.fetchPage({ url: `${P}/idp/x`, form: [["a", "b"]], redirect: "manual" });
    expect([page.status, page.headers.location, page.url]).toEqual([307, "/idp/y", `${P}/idp/x`]);
  });

  it("turns foreign errors into value-free UniErrors", async () => {
    const secret = "SECRET-TOKEN-1";
    const { session } = setup(() => {
      throw new Error(`failed for ${I}/calendar.php?token=${secret}`);
    });
    const error = await session.fetchPage({ url: `${I}/calendar.php?token=${secret}` }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(UniError);
    expect(error).toMatchObject({ kind: "network", host: "ovidius.uni-tuebingen.de" });
    expect(JSON.stringify(error) + String(error)).not.toContain(secret);
  });

  it("enforces maxBytes and the abort signal", async () => {
    const { session } = setup(() => html("x".repeat(50)));
    await expect(session.fetchPage({ url: `${I}/a`, maxBytes: 10 })).rejects.toMatchObject({ kind: "too-large" });
    const signal = { aborted: true, addEventListener: () => undefined, removeEventListener: () => undefined };
    await expect(session.fetchPage({ url: `${I}/a`, signal })).rejects.toMatchObject({ kind: "aborted" });
  });

  it("downloads to the destination and checks the final URL", async () => {
    const { session, transport } = setup(routes({
      [`GET ovidius.uni-tuebingen.de/goto.php/file/7/download`]: redirect("/ilias.php?cmd=sendfile&ref_id=7"),
      [`GET ovidius.uni-tuebingen.de/ilias.php`]: { status: 200, headers: { "content-type": "application/pdf" }, body: "%PDF-1.7" },
      [`GET ovidius.uni-tuebingen.de/away`]: redirect("https://evil.example/file.pdf"),
    }));
    const file = await session.download({ url: `${I}/goto.php/file/7/download`, destination: "tmp/1", maxBytes: 100 });
    expect([file.status, file.bytes, transport.files.get("tmp/1")]).toEqual([200, 8, "%PDF-1.7"]);
    expect(transport.sent[1]?.headers.accept).toBe("*/*");
    await expect(session.download({ url: `${I}/away`, destination: "tmp/2", maxBytes: 100 })).rejects.toSatisfy(blocked);
  });

  it("with the hosts' last answers: 15 s for a host's first answer, its whole limit once it answered (the final host too)", async () => {
    const fake = createFakeTransport(routes({
      [`GET ovidius.uni-tuebingen.de/shib_login.php`]: redirect(`${P}/idp/profile/SAML2/Redirect/SSO`),
      [`GET idp.uni-tuebingen.de/idp/profile/SAML2/Redirect/SSO`]: html("form"),
      [`GET ovidius.uni-tuebingen.de/goto.php/file/7/download`]: { status: 200, body: "%PDF" },
      [`GET alma.uni-tuebingen.de/a`]: html("x"),
    }));
    const limits: (number | undefined)[] = [];
    const transport: Transport = {
      text: (request) => (limits.push(request.answerTimeoutMs), fake.text(request)),
      download: (request) => (limits.push(request.answerTimeoutMs), fake.download(request)),
      clearCookies: (hosts) => fake.clearCookies(hosts),
    };
    const contact = createHostContact({ clock: { now: () => 0 } });
    const free = { acquire: async () => () => undefined };
    const session = createSession({ service: "ilias", transport, throttle: free, userAgent: "UA/1", contact });
    const download = () => session.download({ url: `${I}/goto.php/file/7/download`, destination: "tmp/1", maxBytes: 100 });
    await session.fetchPage({ url: `${I}/shib_login.php` });
    await session.fetchPage({ url: `${P}/idp/profile/SAML2/Redirect/SSO` });
    await download();
    // ILIAS's first page waits 15 s for its answer; the IdP it redirected to counts as answered, and so does ILIAS for its files.
    expect(limits).toEqual([LIMITS.firstAnswerTimeoutMs, undefined, LIMITS.pageTimeoutMs]);
    // Without the hosts' answers (the canary): a page waits its whole limit, a download's first answer a page's.
    const plain = createSession({ service: "alma", transport, throttle: free, userAgent: "UA/1" });
    await plain.fetchPage({ url: `${A}/a` });
    expect(limits.at(-1)).toBeUndefined();
    // A first download's first answer is as short as a page's.
    const fresh = createSession({ service: "ilias", transport, throttle: free, userAgent: "UA/1", contact: createHostContact({ clock: { now: () => 0 } }) });
    await fresh.download({ url: `${I}/goto.php/file/7/download`, destination: "tmp/2", maxBytes: 100 });
    expect(limits.at(-1)).toBe(LIMITS.firstAnswerTimeoutMs);
  });

  it("clears only the service's cookies", async () => {
    const { session, transport } = setup(() => html("x"), "alma");
    await session.clearCookies();
    expect(transport.cleared).toBe(1);
    expect(session.hosts).toEqual(["alma.uni-tuebingen.de"]);
  });

  it("reads Retry-After seconds", () => {
    expect(retryAfterSeconds({ "retry-after": "120" })).toBe(120);
    expect(retryAfterSeconds({ "retry-after": "Wed, 21 Oct 2026 07:28:00 GMT" })).toBeNull();
    expect(retryAfterSeconds({})).toBeNull();
  });
});

describe("createThrottle", () => {
  it("allows two requests at once, starts at least 400 ms apart", async () => {
    const { clock, sleep } = testClock();
    const throttle = createThrottle(THROTTLE.ilias, { clock, sleep });
    const first = await throttle.acquire();
    const second = await throttle.acquire();
    expect(clock.t).toBe(400);
    let thirdStarted = false;
    const third = throttle.acquire().then((release) => {
      thirdStarted = true;
      return release;
    });
    for (let i = 0; i < 10; i++) await Promise.resolve();
    expect(thirdStarted).toBe(false);
    first();
    first(); // releasing twice gives back one slot only
    (await third)();
    expect(clock.t).toBe(800);
    second();
    clock.t += 5000;
    (await throttle.acquire())();
    expect(clock.t).toBe(5800);
  });

  it("keeps Alma at one request per 2 s, a request holding its slot through redirects", async () => {
    const { transport, session, clock } = setup(routes({
      [`GET alma.uni-tuebingen.de/a`]: redirect("/b"),
      [`GET alma.uni-tuebingen.de/b`]: html("ok"),
    }), "alma");
    const stamps: number[] = [];
    await Promise.all([1, 2, 3].map(async () => {
      await session.fetchPage({ url: `${A}/a` });
      stamps.push(clock.t);
    }));
    expect(transport.sent).toHaveLength(6);
    expect(stamps).toEqual([0, 2000, 4000]);
  });

  it("keeps Alma's pace when it never answers: one request each, no retry", async () => {
    // Outside the university network without eduVPN. A stub probe: the real one shares and reuses its answer (timeoutProbe.test.ts).
    let probes = 0;
    const probe = { websiteAnswers: async () => (probes++, true) };
    const { clock, sleep } = testClock();
    const starts: number[] = [];
    const transport = createFakeTransport(() => {
      starts.push(clock.t);
      throw new UniError("timeout", { host: "alma.uni-tuebingen.de" });
    });
    const throttle = createThrottle(THROTTLE.alma, { clock, sleep });
    const session = createSession({ service: "alma", transport, throttle, userAgent: "UA/1", probe });
    const errors = await Promise.all([1, 2, 3].map(() => session.fetchPage({ url: `${A}/a` }).catch((error: unknown) => error)));
    expect(errors.map((error) => (error instanceof UniError ? error.kind : error))).toEqual(["vpn-required", "vpn-required", "vpn-required"]);
    expect([transport.sent.length, probes]).toEqual([3, 3]);
    expect(starts).toEqual([0, 2000, 4000]);
  });
});
