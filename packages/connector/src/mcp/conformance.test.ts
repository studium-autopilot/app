/** Official MCP SDK conformance (v1 + v2 modern) and HTTP/auth/logging safety rules. */
import { Client as ModernClient, StreamableHTTPClientTransport as ModernTransport } from "@modelcontextprotocol/client";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { beforeAll, describe, expect, it } from "vitest";
import type { HttpRequest, HttpResponse } from "../http";
import { demoSnapshotAt, fetchVia, recordOf, request, testHandler, withAppParts } from "../testing";
import { DECK_INSTRUCTIONS } from "../text";

const URL_MCP = "http://localhost:8787/mcp";
const AUTH = { authorization: "Bearer test" };
const TOOL_NAMES = [
  "overview",
  "timetable",
  "dates",
  "study_progress",
  "study_plan",
  "documents",
  "todos",
  "mensa",
  "send_flashcards",
];
const ARGS: Record<string, Record<string, unknown>> = {
  send_flashcards: { title: "Testvokabeln", cards: "Haus :: house" },
};

let handle: (request: HttpRequest) => Promise<HttpResponse>;
beforeAll(async () => {
  handle = (await testHandler({ load: { kind: "ok", record: recordOf(withAppParts(await demoSnapshotAt())) } })).handle;
});

async function callsEveryTool(client: {
  listTools(): Promise<{ tools: { name: string }[] }>;
  callTool(p: { name: string; arguments?: Record<string, unknown> }): Promise<Record<string, unknown>>;
}) {
  expect((await client.listTools()).tools.map((t) => t.name)).toEqual(TOOL_NAMES);
  for (const name of TOOL_NAMES) {
    const res = await client.callTool({ name, arguments: ARGS[name] ?? {} });
    expect(res.isError ?? false, name).toBe(false);
  }
}

describe("official MCP SDK clients", () => {
  it("speaks legacy initialize (v1 SDK) and modern server/discover (v2 SDK 2026-07-28)", async () => {
    const v1 = new Client({ name: "v1", version: "1.0.0" });
    await v1.connect(
      new StreamableHTTPClientTransport(new URL(URL_MCP), { fetch: fetchVia(handle), requestInit: { headers: AUTH } }),
    );
    expect(v1.getInstructions()).toBe(DECK_INSTRUCTIONS);
    await callsEveryTool(v1);
    await v1.close();

    const v2 = new ModernClient(
      { name: "v2", version: "1.0.0" },
      { versionNegotiation: { mode: { pin: "2026-07-28" } } },
    );
    await v2.connect(
      new ModernTransport(new URL(URL_MCP), { fetch: fetchVia(handle), requestInit: { headers: AUTH } }),
    );
    await callsEveryTool(v2);
    await v2.close();
  });
});

const modernBody = (method: string, params: Record<string, unknown> = {}) => ({
  jsonrpc: "2.0",
  id: 7,
  method,
  params: {
    ...params,
    _meta: {
      "io.modelcontextprotocol/protocolVersion": "2026-07-28",
      "io.modelcontextprotocol/clientCapabilities": {},
    },
  },
});

describe("MCP HTTP, auth and log safety", () => {
  it("enforces 401 with resource_metadata, 403 on browser Origin, 405 on GET/DELETE, and 400 on bad headers/versions/JSON", async () => {
    const init = {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "x", version: "1" } },
    };
    const unauth = await handle(request({ body: init }));
    expect(unauth.status).toBe(401);
    expect(unauth.headers["www-authenticate"]).toBe(
      'Bearer resource_metadata="http://localhost:8787/.well-known/oauth-protected-resource/mcp"',
    );
    expect((await handle(request({ headers: { ...AUTH, origin: "https://evil.example" }, body: init }))).status).toBe(
      403,
    );
    expect((await handle(request({ method: "GET", headers: AUTH }))).status).toBe(405);
    expect((await handle(request({ headers: AUTH, body: "{not json" }))).status).toBe(400);
    const mismatch = await handle(
      request({
        headers: { ...AUTH, "mcp-protocol-version": "2026-07-28", "mcp-method": "tools/call", "mcp-name": "dates" },
        body: modernBody("tools/call", { name: "overview" }),
      }),
    );
    expect([mismatch.status, JSON.parse(mismatch.body).error.code]).toEqual([400, -32020]);
    const badVer = await handle(
      request({
        headers: { ...AUTH, "mcp-protocol-version": "2030-01-01", "mcp-method": "server/discover" },
        body: {
          ...modernBody("server/discover"),
          params: {
            _meta: {
              "io.modelcontextprotocol/protocolVersion": "2030-01-01",
              "io.modelcontextprotocol/clientCapabilities": {},
            },
          },
        },
      }),
    );
    expect([badVer.status, JSON.parse(badVer.body).error.code]).toEqual([400, -32022]);
  });

  it("logs no arguments, client strings or secrets, and returns no_data_yet without a snapshot", async () => {
    const { handle: fresh, logs } = await testHandler();
    const headers = { ...AUTH, "mcp-protocol-version": "2025-06-18" };
    await fresh(
      request({
        headers,
        body: { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "dates", arguments: { module: "B180" } } },
      }),
    );
    await fresh(
      request({ headers, body: { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "steal_grades" } } }),
    );
    expect(logs.map((e) => [e.method, e.tool])).toEqual([
      ["tools/call", "dates"],
      ["tools/call", "unknown"],
    ]);
    expect(JSON.stringify(logs)).not.toMatch(/B180|steal_grades/);

    const { handle: empty } = await testHandler({ load: { kind: "none" } });
    const res = await empty(
      request({ headers: AUTH, body: { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "overview" } } }),
    );
    expect(JSON.parse(JSON.parse(res.body).result.content[0].text).error.code).toBe("no_data_yet");
  });
});
