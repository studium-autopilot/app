import { describe, expect, it } from "vitest";
import { SERVICE_HOSTS, THROTTLE } from "../config";
import { UniError } from "../errors";
import { createFakeTransport, html, redirect, routes, type FakeServer } from "./fakeTransport";
import { createSession } from "./session";
import { createThrottle } from "./throttle";
import type { AbortSignalLike } from "./transport";
import { isAllowedUrl } from "./url";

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

function setup(
  server: FakeServer,
  service: "ilias" | "alma" = "ilias",
  finalUrl: "report" | "omit" = "report",
  signal?: AbortSignalLike,
) {
  const transport = createFakeTransport(server, { finalUrl });
  const { clock, sleep } = testClock();
  const session = createSession({
    service,
    transport,
    throttle: createThrottle(THROTTLE[service], { clock, sleep }),
    userAgent: "UA/1",
    ...(signal ? { signal } : {}),
  });
  return { transport, session, clock };
}

/** A signal that is only asked, never listened to: nothing here waits. */
const stopper = () => ({ aborted: false, addEventListener: () => undefined, removeEventListener: () => undefined });

const blocked = (error: unknown) => error instanceof UniError && error.kind === "blocked-host";

describe("createSession", () => {
  it("blocks disallowed request URLs and host tricks before anything goes out", async () => {
    const { transport, session } = setup(() => html("x"));
    for (const url of [
      "https://evil.example/",
      "http://ovidius.uni-tuebingen.de/",
      `${A}/alma/`,
      "/relativ",
      "https://ovidius.uni-tuebingen.de.evil.example/",
      "https://ovidius.uni-tuebingen.de@evil.example/",
      "https://ovidius.uni-tuebingen.de:8443/",
      "https://ovidius%2Euni-tuebingen.de/",
    ]) {
      expect(isAllowedUrl(url, SERVICE_HOSTS.ilias), url).toBe(false);
      await expect(session.fetchPage({ url }), url).rejects.toSatisfy(blocked);
    }
    expect(transport.sent).toHaveLength(0);
    expect(session.isAllowed(`${P}/idp/`)).toBe(true);
  });

  it("checks the final URL after redirects and refuses a transport omitting it", async () => {
    const { session, transport } = setup(
      routes({ "GET ovidius.uni-tuebingen.de/a": redirect("https://evil.example/b") }),
    );
    await expect(session.fetchPage({ url: `${I}/a` })).rejects.toSatisfy(blocked);
    expect(transport.sent.map((sent) => sent.url)).toEqual([`${I}/a`]);
    const alma = setup(routes({ "GET alma.uni-tuebingen.de/x": redirect(`${I}/ilias.php`) }), "alma");
    await expect(alma.session.fetchPage({ url: `${A}/x` })).rejects.toSatisfy(blocked);
    await expect(setup(() => html("x"), "ilias", "omit").session.fetchPage({ url: `${I}/x` })).rejects.toMatchObject({
      kind: "protocol",
    });
  });

  it("ends with its own signal or the request's, whichever comes first, and sends nothing after", async () => {
    for (const first of ["session", "request"] as const) {
      const stops = { session: stopper(), request: stopper() };
      const { transport, session } = setup(() => html("x"), "ilias", "report", stops.session);
      const request = { url: `${I}/a`, signal: stops.request };
      await session.fetchPage(request);
      stops[first].aborted = true;
      await expect(session.fetchPage(request)).rejects.toMatchObject({ kind: "aborted" });
      await expect(session.download({ ...request, destination: "f", maxBytes: 9 })).rejects.toMatchObject({
        kind: "aborted",
      });
      expect(transport.sent).toHaveLength(1);
    }
  });

  it("posts forms, handles manual redirects, enforces maxBytes/abort and wraps errors without secrets", async () => {
    const { transport, session } = setup(
      routes({
        "POST ovidius.uni-tuebingen.de/Shibboleth.sso/SAML2/POST": redirect("/ilias.php?cmd=show", 302, {
          setCookies: ["s=1; Path=/"],
        }),
        "GET ovidius.uni-tuebingen.de/ilias.php": html("Dashboard"),
        "POST idp.uni-tuebingen.de/idp/x": redirect("/idp/y", 307),
        "GET ovidius.uni-tuebingen.de/big": html("x".repeat(50)),
      }),
    );
    const page = await session.fetchPage({
      url: `${I}/Shibboleth.sso/SAML2/POST`,
      form: [["SAMLResponse", "VEVT+/=="]],
    });
    expect([page.status, page.url, page.body, transport.sent[0]?.headers.cookie]).toEqual([
      200,
      `${I}/ilias.php?cmd=show`,
      "Dashboard",
      undefined,
    ]);
    expect(transport.sent[1]?.cookies).toBe("s=1");
    const manual = await session.fetchPage({ url: `${P}/idp/x`, form: [["a", "b"]], redirect: "manual" });
    expect([manual.status, manual.headers.location]).toEqual([307, "/idp/y"]);
    await expect(session.fetchPage({ url: `${I}/big`, maxBytes: 10 })).rejects.toMatchObject({ kind: "too-large" });
    const signal = { aborted: true, addEventListener: () => undefined, removeEventListener: () => undefined };
    await expect(session.fetchPage({ url: `${I}/big`, signal })).rejects.toMatchObject({ kind: "aborted" });

    const secret = "SECRET-TOKEN-1";
    const errSession = setup(() => {
      throw new Error(`failed for ${I}/calendar.php?token=${secret}`);
    }).session;
    const error = await errSession.fetchPage({ url: `${I}/calendar.php?token=${secret}` }).catch((e: unknown) => e);
    expect(error).toMatchObject({ kind: "network", host: "ovidius.uni-tuebingen.de" });
    expect(JSON.stringify(error) + String(error)).not.toContain(secret);
  });

  it("downloads to the destination, checks final URL and clears only the service's cookies", async () => {
    const { session, transport } = setup(
      routes({
        "GET ovidius.uni-tuebingen.de/goto.php/file/7/download": redirect("/ilias.php?cmd=sendfile&ref_id=7"),
        "GET ovidius.uni-tuebingen.de/ilias.php": {
          status: 200,
          headers: { "content-type": "application/pdf" },
          body: "%PDF-1.7",
        },
        "GET ovidius.uni-tuebingen.de/away": redirect("https://evil.example/file.pdf"),
      }),
    );
    const file = await session.download({ url: `${I}/goto.php/file/7/download`, destination: "tmp/1", maxBytes: 100 });
    expect([file.status, file.bytes, transport.files.get("tmp/1")]).toEqual([200, 8, "%PDF-1.7"]);
    await expect(session.download({ url: `${I}/away`, destination: "tmp/2", maxBytes: 100 })).rejects.toSatisfy(
      blocked,
    );
    await session.clearCookies();
    expect(transport.cleared).toBe(1);
  });
});

describe("createThrottle", () => {
  it("keeps the load Philip agreed to: a red test here means stop and ask him, not new numbers", () => {
    expect(THROTTLE.ilias, "at most what PFERD's default does (Philip, 14.12.)").toEqual({
      parallel: 4,
      spacingMs: 250,
    });
    expect(THROTTLE.alma).toEqual({ parallel: 1, spacingMs: 2000 });
  });

  it("allows at most four ILIAS requests in parallel, >= 250 ms apart", async () => {
    const { clock, sleep } = testClock();
    const throttle = createThrottle(THROTTLE.ilias, { clock, sleep });
    const held = [
      await throttle.acquire(),
      await throttle.acquire(),
      await throttle.acquire(),
      await throttle.acquire(),
    ];
    expect(clock.t).toBe(750);
    let fifthStarted = false;
    const fifth = throttle.acquire().then((release) => ((fifthStarted = true), release));
    for (let i = 0; i < 10; i++) await Promise.resolve();
    expect(fifthStarted).toBe(false);
    held[0]?.();
    held[0]?.();
    (await fifth)();
    expect(clock.t).toBe(1000);
    for (const release of held.slice(1)) release();
  });

  it("keeps Alma at one request per 2 s, holding the slot through redirects", async () => {
    const { transport, session, clock } = setup(
      routes({
        "GET alma.uni-tuebingen.de/a": redirect("/b"),
        "GET alma.uni-tuebingen.de/b": html("ok"),
      }),
      "alma",
    );
    const stamps: number[] = [];
    await Promise.all(
      [1, 2, 3].map(async () => {
        await session.fetchPage({ url: `${A}/a` });
        stamps.push(clock.t);
      }),
    );
    expect(transport.sent).toHaveLength(6);
    expect(stamps).toEqual([0, 2000, 4000]);
  });
});
