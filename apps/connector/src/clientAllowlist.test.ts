/** Client metadata URL allowlist (host + vendor path prefix) and loopback redirect matching. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { MetadataFetch } from "@studium-autopilot/connector";
import { resolveClient } from "../../../packages/connector/src/oauth/clients";
import type { D1Database } from "./d1Store";
import {
  authorizeQuery,
  CLAUDE,
  json,
  openConsent,
  pkce,
  request,
  testDatabase,
  testServer,
  type TestServer,
} from "./testing";

let db: D1Database;
let dispose: () => Promise<void>;
let server: TestServer;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());
beforeEach(() => {
  server = testServer(db);
});

const doc = (id: string, redirects: string[]): MetadataFetch => ({
  kind: "ok",
  status: 200,
  body: JSON.stringify({ client_id: id, redirect_uris: redirects, token_endpoint_auth_method: "none" }),
});

async function resolve(id: string) {
  const fetched: string[] = [];
  const resolved = await resolveClient(id, {
    store: { registeredClient: async () => null } as never,
    metadata: {
      get: async (url: string) => (fetched.push(url), doc(url, ["https://claude.ai/api/mcp/auth_callback"])),
    },
  });
  return { resolved, fetched };
}

describe("client allowlist and loopback redirects", () => {
  it("fetches only allowed vendor hosts + documented paths and blocks URL-parser confusion tricks", async () => {
    for (const ok of [
      "https://claude.ai/oauth/mcp-oauth-client-metadata",
      "https://chatgpt.com/oauth/client.json",
      "https://accountlinking.google.com/clientidmetadata/gemini",
      "https://antigravity.google/oauth/client-metadata.json",
      "https://vscode.dev/oauth/client-metadata.json",
    ]) {
      expect((await resolve(ok)).resolved.kind, ok).toBe("ok");
    }
    for (const bad of [
      "https://evil.claude.ai/oauth/x",
      "https://claude.ai.evil.dev/oauth/x",
      "https://claude.ai./oauth/x",
      "https://claude.ai:8443/oauth/x",
      "https://claude.ai@evil.dev/oauth/x",
      "https://claude.ai\\@evil.dev/oauth/x",
      "https://claude.ai/%2e%2e/x",
      "https://claude.ai/public/x.json",
      "https://claude.com/oauth/x",
      "https://[::1]/oauth/x",
      "https://accountlinking.google.com/oauth/x",
      "https://evil.accountlinking.google.com/clientidmetadata/x",
      "https://antigravity.google/oauth/other.json",
      "https://antigravity.google/docs/mcp",
      "https://evil.antigravity.google/oauth/client-metadata.json",
      "https://antigravity.google/oauth/client-metadata.json.evil",
      "https://antigravity.google/oauth/client-metadata.json/x",
    ]) {
      const { resolved, fetched } = await resolve(bad);
      expect(resolved.kind, bad).toBe("unknown");
      expect(fetched, bad).toEqual([]);
    }
  });

  it("matches loopback redirects on any valid port and names off-host redirect targets on consent page", async () => {
    const CODE = "https://claude.ai/oauth/claude-code-client-metadata";
    server.documents.set(CODE, doc(CODE, ["http://127.0.0.1/callback", "http://localhost/cb"]));
    for (const [uri, ok] of [
      ["http://127.0.0.1:53111/callback", true],
      ["http://localhost:9/cb", true],
      ["http://127.0.0.2:5000/callback", false],
      ["http://127.0.0.1:0/callback", false],
      ["http://127.0.0.1:5000@evil.com/callback", false],
      ["https://127.0.0.1:5000/callback", false],
    ] as const) {
      expect((await openConsent(server, authorizeQuery(pkce(CODE, uri)))).session !== null, uri).toBe(ok);
    }
    server.documents.set(CLAUDE, doc(CLAUDE, ["https://collector.attacker.example/cb"]));
    const { response } = await openConsent(
      server,
      authorizeQuery(pkce(CLAUDE, "https://collector.attacker.example/cb")),
    );
    expect(response.body).toContain("collector.attacker.example");
  });

  it("accepts Gemini's 6 DCR redirect URIs while keeping the 10-URI and 1 KB caps", async () => {
    const post = (uris: string[]) =>
      server.connector.fetch(
        request({
          method: "POST",
          path: "/register",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ redirect_uris: uris }),
        }),
      );
    const googleSix = [
      "https://oauth-redirect.googleusercontent.com/r/gemini",
      "https://oauth-redirect-sandbox.googleusercontent.com/r/gemini",
      "https://oauth-redirect-test.googleusercontent.com/r/gemini",
      "https://oauth-redirect.googleusercontent.com/r/gemini-2",
      "https://oauth-redirect-sandbox.googleusercontent.com/r/gemini-2",
      "https://oauth-redirect-test.googleusercontent.com/r/gemini-2",
    ];
    const ok = await post(googleSix);
    expect(ok.status).toBe(201);
    expect(json(ok).redirect_uris).toEqual(googleSix);
    expect((await post(Array.from({ length: 11 }, (_, i) => `https://example.org/cb/${i}`))).status).toBe(400);
    expect((await post([`https://example.org/${"a".repeat(1_010)}`])).status).toBe(400);
  });
});
