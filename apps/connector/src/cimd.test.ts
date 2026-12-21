/**
 * Clients named by a metadata URL (CIMD): the server fetches a stranger's URL, so SSRF is the risk. A URL that could reach a
 * private, loopback or link-local address in any spelling is refused before any fetch; the Worker's fetcher follows no redirect,
 * reads at most 5 KB and waits at most 3 s.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { METADATA_MAX_BYTES } from "@studium-autopilot/connector";
import type { D1Database } from "./d1Store";
import { metadataFetcher } from "./outbound";
import { authorizeQuery, CLAUDE_CALLBACK, openConsent, pkce, testDatabase, testServer } from "./testing";

let db: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());

describe("SSRF on the CIMD fetch", () => {
  it("never fetches a client id on a private, loopback or link-local address, in any spelling", async () => {
    const server = testServer(db);
    const refused = [
      "https://127.0.0.1/client",
      "https://127.1/client",
      "https://2130706433/client",
      "https://0x7f.0.0.1/client",
      "https://0177.0.0.1/client",
      "https://10.0.0.8/client",
      "https://192.168.1.1/client",
      "https://172.16.0.1/client",
      "https://169.254.169.254/latest/meta-data",
      "https://[::1]/client",
      "https://[fe80::1]/client",
      "https://[::ffff:127.0.0.1]/client",
      "https://localhost/client",
      "https://api.localhost/client",
      "https://printer.local/client",
      "https://metadata.google.internal/client",
      "https://router.home.arpa/client",
      "https://intranet/client",
      "http://claude.ai/oauth/mcp-oauth-client-metadata",
      "https://claude.ai:8443/oauth/mcp-oauth-client-metadata",
      "https://user@claude.ai/oauth/mcp-oauth-client-metadata",
      "https://claude.ai/",
      "https://claude.ai/oauth/../client",
      "https://claude.ai/client?x=1",
      "https://claude.ai/client#x",
      "https://claude.ai%2F@evil.example/client",
    ];
    for (const clientId of refused) {
      const { response, session } = await openConsent(server, authorizeQuery({ ...pkce(), clientId }));
      expect([response.status, session], clientId).toEqual([400, null]);
    }
    expect(server.fetched).toEqual([]);
  });

  it("refuses a document that names another client id, lists no redirect, or wants a client secret", async () => {
    const server = testServer(db);
    const id = "https://chatgpt.com/oauth/client.json";
    const documents = [
      { client_id: "https://chatgpt.com/oauth/other.json", redirect_uris: [CLAUDE_CALLBACK] },
      { client_id: id, redirect_uris: [] },
      { client_id: id, redirect_uris: ["myapp://callback"] },
      { client_id: id, redirect_uris: [CLAUDE_CALLBACK], token_endpoint_auth_method: "client_secret_basic" },
      { client_id: id, redirect_uris: [CLAUDE_CALLBACK], grant_types: ["client_credentials"] },
    ];
    for (const document of documents) {
      server.documents.set(id, { kind: "ok", status: 200, body: JSON.stringify(document) });
      const { response, session } = await openConsent(server, authorizeQuery({ ...pkce(id, CLAUDE_CALLBACK) }));
      expect([response.status, session], JSON.stringify(document)).toEqual([400, null]);
    }
    server.documents.set(id, { kind: "ok", status: 404, body: "" });
    expect((await openConsent(server, authorizeQuery(pkce(id, CLAUDE_CALLBACK)))).session).toBeNull();
  });

  const fetcher = (respond: (url: string, init: RequestInit) => Promise<Response>) => metadataFetcher(respond);

  it("follows no redirect: a 3xx (or an opaque redirect) fails, its target is never requested", async () => {
    const asked: string[] = [];
    const get = fetcher(async (url, init) => {
      asked.push(url);
      expect(init.redirect).toBe("manual");
      return new Response(null, { status: 302, headers: { location: "http://169.254.169.254/latest" } });
    });
    expect(await get.get("https://tool.example/client")).toEqual({ kind: "failed", reason: "redirect" });
    expect(asked).toEqual(["https://tool.example/client"]);
  });

  it("reads at most 5 KB, whether or not the length is announced", async () => {
    const big = "x".repeat(METADATA_MAX_BYTES + 1);
    const announced = fetcher(async () => new Response(big, { status: 200 }));
    expect(await announced.get("https://tool.example/client")).toEqual({ kind: "failed", reason: "too-large" });
    const streamed = fetcher(async () => {
      const chunk = new TextEncoder().encode("y".repeat(1024));
      let sent = 0;
      const body = new ReadableStream<Uint8Array>({
        pull: (controller) => (sent++ < 100 ? controller.enqueue(chunk) : controller.close()),
      });
      return new Response(body, { status: 200 });
    });
    expect(await streamed.get("https://tool.example/client")).toEqual({ kind: "failed", reason: "too-large" });
    const small = fetcher(async () => new Response('{"ok":1}', { status: 200 }));
    expect(await small.get("https://tool.example/client")).toEqual({ kind: "ok", status: 200, body: '{"ok":1}' });
  });

  it("gives up after 3 seconds", async () => {
    const slow = fetcher(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) =>
          init.signal?.addEventListener("abort", () => reject(init.signal?.reason ?? new Error("aborted"))),
        ),
    );
    const started = performance.now();
    expect(await slow.get("https://tool.example/client")).toEqual({ kind: "failed", reason: "timeout" });
    expect(performance.now() - started).toBeGreaterThanOrEqual(2_900);
  }, 10_000);
});
