import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
    headers: {
      forEach: (callback) => headers.forEach(callback),
      get: (name) => headers.get(name.toLowerCase()) ?? null,
    },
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
  url,
  method: "GET",
  headers: { accept: "text/html" },
  body: null,
  redirect: "follow",
  timeoutMs: 1000,
  maxBytes: 1000,
  signal: null,
  ...patch,
});

describe("fetch transport", () => {
  it("follows redirects with per-host cookies, respects manual 3xx and drops body on 303 only", async () => {
    const form = {
      method: "POST" as const,
      headers: { accept: "text/html", "content-type": "application/x-www-form-urlencoded" },
    };
    const { transport, sent } = fake({
      "GET https://ovidius.uni-tuebingen.de/shib_login.php": {
        status: 302,
        headers: { location: "https://idp.uni-tuebingen.de/idp/x", "set-cookie": "_shibstate=1; Path=/" },
      },
      "GET https://idp.uni-tuebingen.de/idp/x": {
        status: 302,
        headers: { location: "/idp/form", "set-cookie": "JSESSIONID=j; Path=/idp" },
      },
      "GET https://idp.uni-tuebingen.de/idp/form": { status: 200, body: "Grüße" },
      "POST https://ovidius.uni-tuebingen.de/Shibboleth.sso/SAML2/POST": {
        status: 303,
        headers: { location: "/ilias.php" },
      },
      "GET https://ovidius.uni-tuebingen.de/ilias.php": { status: 200, body: "dashboard" },
      "POST https://alma.uni-tuebingen.de/a": { status: 307, headers: { location: "https://alma.uni-tuebingen.de/b" } },
      "POST https://alma.uni-tuebingen.de/b": { status: 200, body: "ok" },
    });
    const page = await transport.text(request("https://ovidius.uni-tuebingen.de/shib_login.php"));
    expect(page).toMatchObject({ status: 200, url: "https://idp.uni-tuebingen.de/idp/form", body: "Grüße" });
    expect(sent.map((s) => s.init.headers.cookie ?? null)).toEqual([null, null, "JSESSIONID=j"]);
    await transport.text(
      request("https://ovidius.uni-tuebingen.de/Shibboleth.sso/SAML2/POST", { ...form, body: "SAMLResponse=x" }),
    );
    expect(sent.at(-1)?.init).toMatchObject({ method: "GET", body: null });
    const kept = await transport.text(request("https://alma.uni-tuebingen.de/a", { ...form, body: "x=1" }));
    expect(kept.body).toBe("ok");
    expect(sent.at(-1)?.init).toMatchObject({ method: "POST", body: "x=1" });
  });

  it("checks allowedHosts on every hop before sending it and blocks http or foreign redirects", async () => {
    const hosts = ["ovidius.uni-tuebingen.de", "idp.uni-tuebingen.de"];
    const { transport, sent, written } = fake({
      "GET https://ovidius.uni-tuebingen.de/a": { status: 302, headers: { location: "https://evil.example/steal" } },
      "GET https://ovidius.uni-tuebingen.de/b": {
        status: 302,
        headers: { location: "http://ovidius.uni-tuebingen.de/c" },
      },
    });
    await expect(
      transport.text(request("https://ovidius.uni-tuebingen.de/a", { allowedHosts: hosts })),
    ).rejects.toMatchObject({ kind: "blocked-host", host: "evil.example" });
    await expect(
      transport.text(request("https://ovidius.uni-tuebingen.de/b", { allowedHosts: hosts })),
    ).rejects.toMatchObject({ kind: "blocked-host" });
    await expect(
      transport.download({
        ...request("https://ovidius.uni-tuebingen.de/a", { allowedHosts: hosts }),
        destination: "tmp/x",
      }),
    ).rejects.toMatchObject({ kind: "blocked-host" });
    expect(sent.every((s) => s.url.startsWith("https://ovidius.uni-tuebingen.de/"))).toBe(true);
    expect(written.has("tmp/x")).toBe(false);
  });

  it("enforces maxBytes, maps network errors and streams downloads", async () => {
    const { transport, written } = fake({
      "GET https://alma.uni-tuebingen.de/big": { status: 200, body: "x".repeat(50) },
      "GET https://ovidius.uni-tuebingen.de/file": {
        status: 200,
        headers: { "content-type": "application/pdf" },
        body: "%PDF-1.4 demo",
      },
    });
    await expect(transport.text(request("https://alma.uni-tuebingen.de/big", { maxBytes: 10 }))).rejects.toMatchObject({
      kind: "too-large",
    });
    await expect(transport.text(request("https://alma.uni-tuebingen.de/none"))).rejects.toBeInstanceOf(UniError);
    const result = await transport.download({
      ...request("https://ovidius.uni-tuebingen.de/file", { maxBytes: 100 }),
      destination: "tmp/a.part",
    });
    expect(result).toMatchObject({ status: 200, bytes: 13 });
    expect((written.get("tmp/a.part") ?? []).map((c) => new web.TextDecoder().decode(c)).join("")).toBe(
      "%PDF-1.4 demo",
    );
  });

  it("sends anonymous requests without cookies and keeps none", async () => {
    const { transport, sent } = fake({
      "GET https://ovidius.uni-tuebingen.de/a": {
        status: 200,
        headers: { "set-cookie": "shared=1; Domain=uni-tuebingen.de; Path=/" },
      },
      "GET https://idp.uni-tuebingen.de/b": { status: 200, headers: { "set-cookie": "anon=1; Path=/" } },
    });
    await transport.text(request("https://ovidius.uni-tuebingen.de/a"));
    await transport.text(request("https://idp.uni-tuebingen.de/b", { anonymous: true }));
    await transport.text(request("https://idp.uni-tuebingen.de/b"));
    expect(sent.map((s) => s.init.headers.cookie ?? null)).toEqual([null, null, "shared=1"]);
  });
});

describe("fetch transport time limits", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("ends silent requests at answerTimeoutMs or timeoutMs and honours abort", async () => {
    const deaf: FetchLike = () => new Promise<never>(() => undefined);
    const transport = createFetchTransport({
      fetch: deaf,
      jar: createCookieJar(),
      clock: { now: () => Date.now() },
      openWriter: async () => ({ write: async () => undefined, close: async () => undefined }),
    });
    const short = transport
      .text(request("https://ovidius.uni-tuebingen.de/x", { timeoutMs: 60_000, answerTimeoutMs: 15_000 }))
      .catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(15_000);
    expect(await short).toMatchObject({ kind: "timeout", status: null });

    const listeners: (() => void)[] = [];
    const signal = {
      aborted: false,
      addEventListener: (_: "abort", run: () => void) => void listeners.push(run),
      removeEventListener: () => undefined,
    };
    const aborted = transport
      .text(request("https://alma.uni-tuebingen.de/x", { timeoutMs: 60_000, signal }))
      .catch((e: unknown) => e);
    signal.aborted = true;
    listeners.forEach((run) => run());
    expect(await aborted).toMatchObject({ kind: "aborted" });
  });
});
