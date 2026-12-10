/**
 * SSRF through the client metadata fetch (security review 17.11.2026, attack 3). Which client ids pass the URL check, which are
 * fetched at all, and what the fetcher does with redirects, size and time. A public name that resolves to a private address
 * (`127.0.0.1.nip.io`) passes any URL check; since finding 5 only the known clients' hosts are fetched, so it never is.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { isMetadataUrl } from "../../../packages/connector/src/oauth/clients";
import type { D1Database } from "./d1Store";
import { metadataFetcher } from "./outbound";
import { authorizeQuery, openConsent, pkce, testDatabase, testServer } from "./testing";

describe("the URL check", () => {
  const refused = [
    "https://127.0.0.1/x",
    "https://127.1/x",
    "https://2130706433/x",
    "https://0x7f.0.0.1/x",
    "https://0177.0.0.1/x",
    "https://017700000001/x",
    "https://0.0.0.0/x",
    "https://0/x",
    "https://[::1]/x",
    "https://[::ffff:127.0.0.1]/x",
    "https://[::ffff:7f00:1]/x",
    "https://localhost/x",
    "https://localhost./x",
    "https://evil.com./x",
    "https://foo.localhost/x",
    "https://metadata.google.internal/computeMetadata/v1/",
    "https://router.lan/x",
    "https://nas.home/x",
    "https://printer.local/x",
    "https://1.0.0.127.in-addr.arpa/x",
    "https://evil.com:8443/x",
    "https://user@evil.com/x",
    "https://evil.com/x?y=1",
    "https://evil.com/x#y",
    "https://evil.com/",
    "https://evil.com/a/../b",
    "https://evil.com/%2e%2e/b",
    "https://EVIL.com/x",
    "https://evil.com\\@127.0.0.1/x",
    "http://evil.com/x",
    "https://xn--80AK6AA92E.com/x",
  ];
  it.each(refused)("refuses %s", (url) => expect(isMetadataUrl(url)).toBe(false));
});

describe("what is fetched", () => {
  let db: D1Database;
  let dispose: () => Promise<void>;
  beforeAll(async () => ({ db, dispose } = await testDatabase()));
  afterAll(() => dispose());

  const resolvesPrivate = [
    "https://localtest.me/client.json",
    "https://127.0.0.1.nip.io/client.json",
    "https://169.254.169.254.nip.io/latest/meta-data",
    "https://10.0.0.1.sslip.io/client.json",
    "https://a.b.c.d.e.f.g.h.example-rebind.com/x",
    "https://xn--80ak6aa92e.com/x",
  ];
  it.each(resolvesPrivate)("%s passes the URL check but is never fetched: not a known client's host", async (url) => {
    expect(isMetadataUrl(url)).toBe(true);
    const server = testServer(db);
    const { response, session } = await openConsent(server, authorizeQuery(pkce(url, "https://claude.ai/api/mcp/auth_callback")));
    expect([response.status, session, server.fetched]).toEqual([400, null, []]);
    expect(response.body).toContain("Diese Anwendung hat sich nicht ausgewiesen");
  });

  it("fetches the known clients' documents: Claude, Claude Code, ChatGPT, Codex, VS Code", async () => {
    const server = testServer(db);
    const ids = [
      "https://claude.ai/oauth/mcp-oauth-client-metadata",
      "https://claude.ai/oauth/claude-code-client-metadata",
      "https://chatgpt.com/oauth/client.json",
      "https://chatgpt.com/oauth/codex/client.json",
      "https://vscode.dev/oauth/client-metadata.json",
    ];
    for (const id of ids) await openConsent(server, authorizeQuery(pkce(id, "https://claude.ai/api/mcp/auth_callback")));
    expect(server.fetched).toEqual(ids);
  });
});

describe("the fetcher", () => {
  const fake = (response: () => Promise<Response>) => () => response();

  it("follows no redirect and accepts any content type", async () => {
    const redirected = await metadataFetcher(fake(async () => new Response(null, { status: 302, headers: { location: "https://127.0.0.1/" } }))).get("https://claude.ai/c.json");
    expect(redirected).toEqual({ kind: "failed", reason: "redirect" });
    const text = await metadataFetcher(fake(async () => new Response('{"a":1}', { status: 200, headers: { "content-type": "text/plain" } }))).get("https://claude.ai/c.json");
    expect(text.kind).toBe("ok");
  });

  it("stops at 5 KB even without content-length (chunked)", async () => {
    const endless = new ReadableStream({
      pull(controller) {
        controller.enqueue(new Uint8Array(1024).fill(32));
      },
    });
    expect(await metadataFetcher(fake(async () => new Response(endless, { status: 200 }))).get("https://claude.ai/c.json")).toEqual({ kind: "failed", reason: "too-large" });
  });

  it("gives up after 3 s of a slow-drip body from a real server", async () => {
    const { createServer } = await import("node:http");
    const server = createServer((_request, response) => {
      response.writeHead(200, { "content-type": "application/json" });
      const timer = setInterval(() => response.write(" "), 400);
      response.on("close", () => clearInterval(timer));
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const port = (server.address() as { port: number }).port;
    const started = Date.now();
    const got = await metadataFetcher((input, init) => fetch(input, init)).get(`http://127.0.0.1:${port}/c.json`);
    server.closeAllConnections();
    server.close();
    expect(got).toEqual({ kind: "failed", reason: "timeout" });
    expect(Date.now() - started).toBeLessThan(4_000);
  }, 10_000);
});
