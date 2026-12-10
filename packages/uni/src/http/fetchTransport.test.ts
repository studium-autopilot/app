import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LIMITS } from "../config";
import { UniError } from "../errors";
import { createCookieJar } from "./cookieJar";
import { createFetchTransport, type FetchInit, type FetchLike, type FetchResponseLike } from "./fetchTransport";
import type { TransportRequest } from "./transport";

interface Reply {
  status: number;
  headers?: Record<string, string>;
  body?: string;
}

const web = globalThis as unknown as {
  TextEncoder: new () => { encode(text: string): Uint8Array };
  TextDecoder: new () => { decode(bytes: Uint8Array): string };
};
const encode = (text: string) => new web.TextEncoder().encode(text);

/** A response as expo/fetch gives it on iOS: several Set-Cookie headers arrive joined in one, the body in small chunks. */
function response(reply: Reply): FetchResponseLike {
  const bytes = encode(reply.body ?? "");
  const headers = new Map(Object.entries(reply.headers ?? {}).map(([name, value]) => [name.toLowerCase(), value]));
  const chunks: Uint8Array[] = [];
  for (let i = 0; i < bytes.length; i += 4) chunks.push(bytes.subarray(i, i + 4));
  const reader = {
    read: async () => {
      const value = chunks.shift();
      return value ? { done: false, value } : { done: true };
    },
    cancel: async () => undefined,
  };
  return {
    status: reply.status,
    headers: { forEach: (callback) => headers.forEach(callback), get: (name) => headers.get(name.toLowerCase()) ?? null },
    body: { getReader: () => reader, cancel: async () => undefined },
    arrayBuffer: async () => bytes.slice().buffer as ArrayBuffer,
  };
}

function fake(routes: Record<string, Reply>) {
  const sent: { url: string; init: FetchInit }[] = [];
  const fetch: FetchLike = async (url, init) => {
    sent.push({ url, init });
    const reply = routes[`${init.method} ${url}`];
    if (!reply) throw new TypeError("Network request failed");
    return response(reply);
  };
  const written = new Map<string, Uint8Array[]>();
  const transport = createFetchTransport({
    fetch,
    jar: createCookieJar(),
    clock: { now: () => 0 },
    openWriter: async (destination) => {
      const chunks: Uint8Array[] = [];
      written.set(destination, chunks);
      return { write: async (bytes) => void chunks.push(bytes), close: async () => undefined };
    },
  });
  return { transport, sent, written };
}

const request = (url: string, patch: Partial<TransportRequest> = {}): TransportRequest => ({
  url, method: "GET", headers: { accept: "text/html" }, body: null, redirect: "follow", timeoutMs: 1000, maxBytes: 1000, signal: null, ...patch,
});

describe("fetch transport", () => {
  it("follows redirects itself, keeping cookies per host, also from redirect responses", async () => {
    const { transport, sent } = fake({
      "GET https://ovidius.uni-tuebingen.de/shib_login.php": { status: 302, headers: { location: "https://idp.uni-tuebingen.de/idp/x", "set-cookie": "_shibstate=1; Path=/" } },
      "GET https://idp.uni-tuebingen.de/idp/x": {
        status: 302,
        headers: { location: "/idp/form", "set-cookie": "JSESSIONID=j; Path=/idp, gone=1; Expires=Thu, 01 Jan 1970 00:00:00 GMT" },
      },
      "GET https://idp.uni-tuebingen.de/idp/form": { status: 200, headers: { "content-type": "text/html; charset=utf-8" }, body: "Grüße" },
    });
    const page = await transport.text(request("https://ovidius.uni-tuebingen.de/shib_login.php"));
    expect(page).toMatchObject({ status: 200, url: "https://idp.uni-tuebingen.de/idp/form", body: "Grüße" });
    expect(sent.map((s) => [s.url, s.init.headers.cookie ?? null, s.init.redirect, s.init.credentials])).toEqual([
      ["https://ovidius.uni-tuebingen.de/shib_login.php", null, "manual", "omit"],
      ["https://idp.uni-tuebingen.de/idp/x", null, "manual", "omit"],
      ["https://idp.uni-tuebingen.de/idp/form", "JSESSIONID=j", "manual", "omit"],
    ]);
    // The ILIAS cookie went to ILIAS only; clearing the IdP forgets its session.
    await transport.clearCookies(["idp.uni-tuebingen.de"]);
    await transport.text(request("https://idp.uni-tuebingen.de/idp/form"));
    expect(sent.at(-1)?.init.headers.cookie).toBeUndefined();
  });

  it("returns a 3xx itself for manual, and drops body and content type only for 301/302/303", async () => {
    const form = { method: "POST" as const, headers: { accept: "text/html", "content-type": "application/x-www-form-urlencoded" } };
    const { transport, sent } = fake({
      "POST https://idp.uni-tuebingen.de/login": { status: 302, headers: { location: "https://ovidius.uni-tuebingen.de/done" } },
      "POST https://ovidius.uni-tuebingen.de/Shibboleth.sso/SAML2/POST": { status: 303, headers: { location: "/ilias.php" } },
      "GET https://ovidius.uni-tuebingen.de/ilias.php": { status: 200, body: "dashboard" },
      "POST https://alma.uni-tuebingen.de/a": { status: 307, headers: { location: "https://alma.uni-tuebingen.de/b" } },
      "POST https://alma.uni-tuebingen.de/b": { status: 200, body: "ok" },
    });
    const manual = await transport.text(request("https://idp.uni-tuebingen.de/login", { ...form, body: "p=1", redirect: "manual" }));
    expect(manual).toMatchObject({ status: 302, url: "https://idp.uni-tuebingen.de/login", headers: { location: "https://ovidius.uni-tuebingen.de/done" } });
    await transport.text(request("https://ovidius.uni-tuebingen.de/Shibboleth.sso/SAML2/POST", { ...form, body: "SAMLResponse=x" }));
    expect(sent.at(-1)?.init).toMatchObject({ method: "GET", body: null });
    expect(sent.at(-1)?.init.headers["content-type"]).toBeUndefined();
    const kept = await transport.text(request("https://alma.uni-tuebingen.de/a", { ...form, body: "x=1" }));
    expect(kept.body).toBe("ok");
    expect(sent.at(-1)?.init).toMatchObject({ method: "POST", body: "x=1", headers: { "content-type": "application/x-www-form-urlencoded" } });
  });

  it("stops a body over maxBytes while reading, and maps network errors", async () => {
    const { transport } = fake({ "GET https://alma.uni-tuebingen.de/big": { status: 200, body: "x".repeat(50) } });
    await expect(transport.text(request("https://alma.uni-tuebingen.de/big", { maxBytes: 10 }))).rejects.toMatchObject({ kind: "too-large" });
    const failure = await transport.text(request("https://alma.uni-tuebingen.de/none")).catch((e: unknown) => e);
    expect(failure).toBeInstanceOf(UniError);
    expect(failure).toMatchObject({ kind: "network", host: "alma.uni-tuebingen.de" });
  });

  it("streams downloads to the destination", async () => {
    const { transport, written } = fake({ "GET https://ovidius.uni-tuebingen.de/file": { status: 200, headers: { "content-type": "application/pdf" }, body: "%PDF-1.4 demo" } });
    const result = await transport.download({ ...request("https://ovidius.uni-tuebingen.de/file", { maxBytes: 100 }), destination: "tmp/a.part" });
    expect(result).toMatchObject({ status: 200, bytes: 13, sha256: null });
    const chunks = written.get("tmp/a.part") ?? [];
    expect(chunks.map((chunk) => new web.TextDecoder().decode(chunk)).join("")).toBe("%PDF-1.4 demo");
  });

  it("sends an anonymous request without cookies and keeps none it answers with", async () => {
    const { transport, sent } = fake({
      "GET https://ovidius.uni-tuebingen.de/a": { status: 200, headers: { "set-cookie": "shared=1; Domain=uni-tuebingen.de; Path=/" } },
      "GET https://idp.uni-tuebingen.de/b": { status: 200 },
      "GET https://uni-tuebingen.de/robots.txt": { status: 200, headers: { "set-cookie": "site=1; Path=/" }, body: "User-agent: *" },
    });
    await transport.text(request("https://ovidius.uni-tuebingen.de/a"));
    await transport.text(request("https://idp.uni-tuebingen.de/b", { anonymous: true }));
    await transport.text(request("https://idp.uni-tuebingen.de/b"));
    await transport.text(request("https://uni-tuebingen.de/robots.txt", { anonymous: true }));
    await transport.text(request("https://uni-tuebingen.de/robots.txt"));
    // The domain cookie ILIAS left went out only on the IdP request that wasn't anonymous (never to the website, another
    // service); the site's own cookie was never kept.
    expect(sent.map((s) => s.init.headers.cookie ?? null)).toEqual([null, null, "shared=1", null, null]);
  });

  it("with allowed hosts, checks every hop before sending it: a redirect elsewhere or to http goes nowhere", async () => {
    const hosts = ["ovidius.uni-tuebingen.de", "idp.uni-tuebingen.de"];
    const { transport, sent, written } = fake({
      "GET https://ovidius.uni-tuebingen.de/a": { status: 302, headers: { location: "https://evil.example/steal", "set-cookie": "s=1; Path=/" } },
      "GET https://ovidius.uni-tuebingen.de/b": { status: 302, headers: { location: "http://ovidius.uni-tuebingen.de/c" } },
      "GET https://ovidius.uni-tuebingen.de/d": { status: 302, headers: { location: "https://idp.uni-tuebingen.de/e f" } },
      "GET https://idp.uni-tuebingen.de/e%20f": { status: 200, body: "ok" },
    });
    await expect(transport.text(request("https://ovidius.uni-tuebingen.de/a", { allowedHosts: hosts }))).rejects.toMatchObject({ kind: "blocked-host", host: "evil.example" });
    await expect(transport.text(request("https://ovidius.uni-tuebingen.de/b", { allowedHosts: hosts }))).rejects.toMatchObject({ kind: "blocked-host" });
    await expect(
      transport.download({ ...request("https://ovidius.uni-tuebingen.de/a", { allowedHosts: hosts }), destination: "tmp/x" }),
    ).rejects.toMatchObject({ kind: "blocked-host" });
    // The next hop's URL is encoded as the first one was.
    expect((await transport.text(request("https://ovidius.uni-tuebingen.de/d", { allowedHosts: hosts }))).body).toBe("ok");
    expect(sent.map((s) => s.url)).not.toContain("https://evil.example/steal");
    expect(sent.map((s) => s.url)).not.toContain("http://ovidius.uni-tuebingen.de/c");
    expect(written.has("tmp/x")).toBe(false);
  });

  it("counts a platform error at the time limit as the timeout, with the last answer's status", async () => {
    let now = 0;
    const late = (status: number | null): FetchLike => async () => {
      now += 1000;
      if (status === null) throw new Error("The request timed out.");
      return { ...response({ status }), arrayBuffer: async () => { throw new Error("The request timed out."); }, body: null };
    };
    const transport = (fetch: FetchLike) => createFetchTransport({ fetch, jar: createCookieJar(), clock: { now: () => now }, openWriter: async () => ({ write: async () => undefined, close: async () => undefined }) });
    // NSURLSession's own 60 s fired before ours: no answer at all, so a timeout without a status (what the probe looks for).
    await expect(transport(late(null)).text(request("https://alma.uni-tuebingen.de/x"))).rejects.toMatchObject({ kind: "timeout", status: null });
    // A head came, then the body stalled: a timeout with the head's status, never mistaken for a closed network.
    await expect(transport(late(200)).text(request("https://alma.uni-tuebingen.de/x"))).rejects.toMatchObject({ kind: "timeout", status: 200 });
    // Before the limit the same error is the network's.
    const quick: FetchLike = async () => {
      throw new Error("The Internet connection appears to be offline.");
    };
    await expect(transport(quick).text(request("https://alma.uni-tuebingen.de/x"))).rejects.toMatchObject({ kind: "network" });
  });

  it("gets plain bytes without cookies, up to a cap", async () => {
    const { transport, sent } = fake({ "GET https://raw.example/manifest.json": { status: 200, body: "{}" } });
    expect(await transport.get("https://raw.example/manifest.json", 10)).toEqual({ status: 200, bytes: encode("{}") });
    expect(sent.at(-1)?.init).toMatchObject({ redirect: "follow", credentials: "omit" });
    await expect(transport.get("https://raw.example/manifest.json", 1)).rejects.toMatchObject({ kind: "too-large" });
  });
});

describe("fetch transport time limits", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const noWriter = async () => ({ write: async () => undefined, close: async () => undefined });
  /** A fetch that never answers and ignores its signal, as a platform whose cancel doesn't reach a hanging connection. */
  const deaf: FetchLike = () => new Promise<never>(() => undefined);

  /** How a request settled, and when (fake ms after it went out). */
  async function settle<T>(work: Promise<T>, after: number): Promise<{ at: number | null; value?: T; error?: unknown }> {
    let at: number | null = null;
    const start = Date.now();
    const settled = work.then(
      (value) => ((at = Date.now() - start), { value }),
      (error: unknown) => ((at = Date.now() - start), { error }),
    );
    await vi.advanceTimersByTimeAsync(after);
    return { at, ...(at === null ? {} : await settled) };
  }

  it("ends a page whose first answer doesn't come within its answer limit, as a timeout without status", async () => {
    const transport = createFetchTransport({ fetch: deaf, jar: createCookieJar(), clock: { now: () => Date.now() }, openWriter: noWriter });
    const page = transport.text(request("https://ovidius.uni-tuebingen.de/calendar.php", { timeoutMs: 60_000, answerTimeoutMs: 15_000 }));
    expect((await settle(page, 14_999)).at).toBeNull();
    const ended = await settle(page, 1);
    expect(ended.error).toMatchObject({ kind: "timeout", status: null, host: "ovidius.uni-tuebingen.de" });
  });

  it("ends at its limit and at the caller's abort even when the platform ignores the signal", async () => {
    const transport = createFetchTransport({ fetch: deaf, jar: createCookieJar(), clock: { now: () => Date.now() }, openWriter: noWriter });
    const page = await settle(transport.text(request("https://alma.uni-tuebingen.de/x", { timeoutMs: 60_000 })), 60_000);
    expect([page.at, page.error]).toMatchObject([60_000, { kind: "timeout", status: null }]);
    const listeners: (() => void)[] = [];
    const signal = { aborted: false, addEventListener: (_: "abort", run: () => void) => void listeners.push(run), removeEventListener: () => undefined };
    const aborted = settle(transport.text(request("https://alma.uni-tuebingen.de/x", { timeoutMs: 60_000, signal })), 0);
    signal.aborted = true;
    listeners.forEach((run) => run());
    expect((await aborted).error).toMatchObject({ kind: "aborted" });
  });

  it("writes nothing more of a download once its limit passed, though the platform keeps sending", async () => {
    let more: (() => void) | null = null;
    const chunks = [encode("%PDF"), encode("-1.7")];
    const slowBody: FetchLike = async () => ({
      ...response({ status: 200 }),
      body: {
        cancel: async () => undefined,
        getReader: () => ({
          cancel: async () => undefined,
          // The first chunk at once, the second only when the test lets it through, long after the limit.
          read: () => (chunks.length === 2 ? Promise.resolve({ done: false, value: chunks.shift() }) : new Promise((done) => (more = () => done({ done: false, value: chunks.shift() })))),
        }),
      },
    });
    const written: Uint8Array[] = [];
    const transport = createFetchTransport({
      fetch: slowBody, jar: createCookieJar(), clock: { now: () => Date.now() },
      openWriter: async () => ({ write: async (bytes) => void written.push(bytes), close: async () => undefined }),
    });
    const file = await settle(transport.download({ ...request("https://ovidius.uni-tuebingen.de/f.pdf", { timeoutMs: 1000 }), destination: "tmp/1" }), 1000);
    expect(file.error).toMatchObject({ kind: "timeout", status: 200 });
    (more as (() => void) | null)?.();
    await vi.advanceTimersByTimeAsync(0);
    expect(written.map((bytes) => bytes.length)).toEqual([4]);
  });

  /** A platform that ignores its signal and answers the first hop only when the test says so; a second hop would answer at once. */
  function lateAnswers() {
    const sent: string[] = [];
    const answers: ((reply: FetchResponseLike) => void)[] = [];
    const opened: string[] = [];
    const jar = createCookieJar();
    const late: FetchLike = (url) => {
      sent.push(url);
      return sent.length === 1 ? new Promise((answer) => void answers.push(answer)) : Promise.resolve(response({ status: 200 }));
    };
    const transport = createFetchTransport({
      fetch: late, jar, clock: { now: () => Date.now() }, openWriter: async (destination) => (opened.push(destination), noWriter()),
    });
    return { transport, jar, sent, opened, answer: (reply: Reply) => answers.shift()?.(response(reply)) };
  }

  it("drops a redirect that comes after the limit: its cookie isn't stored, the next hop isn't sent", async () => {
    const late = lateAnswers();
    const page = await settle(late.transport.text(request("https://ovidius.uni-tuebingen.de/shib_login.php", { answerTimeoutMs: 15_000 })), 15_000);
    expect(page.error).toMatchObject({ kind: "timeout", status: null });
    await vi.advanceTimersByTimeAsync(5_000);
    late.answer({ status: 302, headers: { location: "https://idp.uni-tuebingen.de/idp/profile/SAML2/Redirect/SSO", "set-cookie": "late=1; Path=/" } });
    await vi.advanceTimersByTimeAsync(0);
    expect([late.sent.length, late.jar.header("https://ovidius.uni-tuebingen.de/x", Date.now())]).toEqual([1, null]);
  });

  it("drops a download's answer that comes after the limit: the file the caller deleted isn't opened again", async () => {
    const late = lateAnswers();
    const download = { ...request("https://ovidius.uni-tuebingen.de/f.pdf", { timeoutMs: 300_000, answerTimeoutMs: 15_000 }), destination: "tmp/doc-1" };
    expect((await settle(late.transport.download(download), 15_000)).error).toMatchObject({ kind: "timeout", status: null });
    await vi.advanceTimersByTimeAsync(1_000);
    late.answer({ status: 200, headers: { "content-length": "4" }, body: "%PDF" });
    await vi.advanceTimersByTimeAsync(0);
    expect(late.opened).toEqual([]);
  });

  it("waits the first answer's limit for a plain GET (the central data), the whole minute once it answered", async () => {
    const transport = createFetchTransport({ fetch: deaf, jar: createCookieJar(), clock: { now: () => Date.now() }, openWriter: noWriter });
    const silent = await settle(transport.get("https://raw.example/manifest.json", 100), LIMITS.firstAnswerTimeoutMs);
    expect([silent.at, silent.error]).toMatchObject([LIMITS.firstAnswerTimeoutMs, { kind: "timeout", status: null }]);
    const stalled: FetchLike = async () => ({ ...response({ status: 200 }), body: null, arrayBuffer: () => new Promise<never>(() => undefined) });
    const slow = createFetchTransport({ fetch: stalled, jar: createCookieJar(), clock: { now: () => Date.now() }, openWriter: noWriter });
    const body = await settle(slow.get("https://raw.example/manifest.json", 100), 60_000);
    expect([body.at, body.error]).toMatchObject([60_000, { kind: "timeout", status: 200 }]);
  });
});
