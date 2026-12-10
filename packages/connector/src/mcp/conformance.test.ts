/**
 * The official MCP SDK clients against the in-process handler: v1 (`@modelcontextprotocol/sdk` 1.32.2, which speaks up to
 * 2025-11-25) and v2 (`@modelcontextprotocol/client` 2.4.0, which adds 2026-07-28 and `server/discover`). Both validate every
 * tool result against its output schema. The HTTP rules (400, 405, 403, 401) are checked with plain requests.
 */
import { Client as ModernClient, StreamableHTTPClientTransport as ModernTransport } from "@modelcontextprotocol/client";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { beforeAll, describe, expect, it } from "vitest";
import type { HttpRequest, HttpResponse } from "../http";
import { demoSnapshotAt, fetchVia, recordOf, request, testHandler, withAppParts } from "../testing";
import { DECK_INSTRUCTIONS } from "../text";

const URL_MCP = "http://localhost:8787/mcp";
const AUTH = { authorization: "Bearer test" };
const TOOL_NAMES = ["overview", "timetable", "dates", "study_progress", "study_plan", "documents", "todos", "mensa", "send_flashcards"];
/** What a tool can't be called without; the others are called with none. */
const ARGUMENTS: Record<string, Record<string, unknown>> = { send_flashcards: { title: "Testvokabeln", cards: "Haus :: house\nBaum ::: tree" } };

let handle: (request: HttpRequest) => Promise<HttpResponse>;
const seen: HttpRequest[] = [];
beforeAll(async () => {
  // With the invented app parts, so every tool answers and the clients check each answer against its output schema.
  const handler = (await testHandler({ load: { kind: "ok", record: recordOf(withAppParts(await demoSnapshotAt())) } })).handle;
  handle = async (incoming) => {
    seen.push(incoming);
    return handler(incoming);
  };
});

interface AnyClient {
  listTools(): Promise<{ tools: { name: string }[] }>;
  callTool(params: { name: string; arguments?: Record<string, unknown> }): Promise<Record<string, unknown>>;
}

async function callsEveryTool(client: AnyClient) {
  expect((await client.listTools()).tools.map((tool) => tool.name)).toEqual(TOOL_NAMES);
  for (const name of TOOL_NAMES) {
    const result = await client.callTool({ name, arguments: ARGUMENTS[name] ?? {} });
    expect(result.isError ?? false, name).toBe(false);
    expect(result.structuredContent, name).toEqual(expect.any(Object));
  }
}

describe("official SDK clients", () => {
  it("v1 client: initialize on 2025-11-25, then lists and calls every tool", async () => {
    const client = new Client({ name: "conformance-v1", version: "1.0.0" });
    await client.connect(new StreamableHTTPClientTransport(new URL(URL_MCP), { fetch: fetchVia(handle), requestInit: { headers: AUTH } }));
    expect(client.getServerVersion()).toMatchObject({ name: "studium-autopilot", title: "Studium Autopilot" });
    expect(client.getInstructions()).toBe(DECK_INSTRUCTIONS);
    await callsEveryTool(client);
    await client.close();
    expect(seen.find((r) => r.body.includes('"initialize"'))?.body).toContain('"protocolVersion":"2025-11-25"');
  });

  it("v2 client, legacy: initialize on 2025-06-18, then lists and calls every tool", async () => {
    seen.length = 0;
    const client = new ModernClient({ name: "conformance-v2-legacy", version: "1.0.0" }, { supportedProtocolVersions: ["2025-06-18"] });
    await client.connect(new ModernTransport(new URL(URL_MCP), { fetch: fetchVia(handle), requestInit: { headers: AUTH } }));
    await callsEveryTool(client);
    await client.close();
    const initialize = seen.find((r) => r.body.includes('"initialize"'));
    expect(initialize?.body).toContain('"protocolVersion":"2025-06-18"');
    expect(seen.filter((r) => r.body.includes('"tools/call"')).every((r) => r.header("mcp-protocol-version") === "2025-06-18")).toBe(true);
  });

  it("v2 client, 2026-07-28: server/discover with the version, method and name headers, then lists and calls every tool", async () => {
    seen.length = 0;
    const client = new ModernClient({ name: "conformance-v2-modern", version: "1.0.0" }, { versionNegotiation: { mode: { pin: "2026-07-28" } } });
    await client.connect(new ModernTransport(new URL(URL_MCP), { fetch: fetchVia(handle), requestInit: { headers: AUTH } }));
    await callsEveryTool(client);
    await client.close();
    expect(seen.some((r) => r.body.includes('"initialize"'))).toBe(false);
    const discover = seen.find((r) => r.header("mcp-method") === "server/discover");
    expect(discover?.header("mcp-protocol-version")).toBe("2026-07-28");
    const calls = seen.filter((r) => r.header("mcp-method") === "tools/call");
    expect(calls.map((r) => r.header("mcp-name"))).toEqual(TOOL_NAMES);
  });
});

const modernBody = (method: string, params: Record<string, unknown> = {}) => ({
  jsonrpc: "2.0",
  id: 7,
  method,
  params: { ...params, _meta: { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientCapabilities": {} } },
});

describe("HTTP rules", () => {
  it("answers server/discover with the versions, capabilities, instructions and identity", async () => {
    const response = await handle(request({ headers: { ...AUTH, "mcp-protocol-version": "2026-07-28", "mcp-method": "server/discover" }, body: modernBody("server/discover") }));
    expect(response.status).toBe(200);
    expect(JSON.parse(response.body).result).toMatchObject({
      resultType: "complete",
      supportedVersions: ["2026-07-28", "2025-11-25", "2025-06-18"],
      capabilities: { tools: {} },
      instructions: DECK_INSTRUCTIONS,
      _meta: { "io.modelcontextprotocol/serverInfo": { name: "studium-autopilot" } },
    });
  });

  it("refuses a header that disagrees with the body with 400 and -32020", async () => {
    const wrongName = await handle(
      request({ headers: { ...AUTH, "mcp-protocol-version": "2026-07-28", "mcp-method": "tools/call", "mcp-name": "dates" }, body: modernBody("tools/call", { name: "overview" }) }),
    );
    expect(wrongName.status).toBe(400);
    expect(JSON.parse(wrongName.body).error.code).toBe(-32020);
    const wrongMethod = await handle(request({ headers: { ...AUTH, "mcp-protocol-version": "2026-07-28", "mcp-method": "tools/list" }, body: modernBody("server/discover") }));
    expect([wrongMethod.status, JSON.parse(wrongMethod.body).error.code]).toEqual([400, -32020]);
    const missing = await handle(request({ headers: { ...AUTH, "mcp-method": "server/discover" }, body: modernBody("server/discover") }));
    expect([missing.status, JSON.parse(missing.body).error.code]).toEqual([400, -32020]);
    const encoded = await handle(
      request({ headers: { ...AUTH, "mcp-protocol-version": "2026-07-28", "mcp-method": "tools/call", "mcp-name": "=?base64?b3ZlcnZpZXc=?=" }, body: modernBody("tools/call", { name: "overview" }) }),
    );
    expect(encoded.status).toBe(200);
  });

  it("refuses a protocol version it doesn't speak with 400 and -32022, naming the ones it does", async () => {
    const body = { ...modernBody("server/discover"), params: { _meta: { "io.modelcontextprotocol/protocolVersion": "2030-01-01", "io.modelcontextprotocol/clientCapabilities": {} } } };
    const response = await handle(request({ headers: { ...AUTH, "mcp-protocol-version": "2030-01-01", "mcp-method": "server/discover" }, body }));
    expect(response.status).toBe(400);
    expect(JSON.parse(response.body).error).toMatchObject({ code: -32022, data: { supported: ["2026-07-28", "2025-11-25", "2025-06-18"], requested: "2030-01-01" } });
  });

  it("answers GET and DELETE with 405", async () => {
    for (const method of ["GET", "DELETE"]) {
      const response = await handle(request({ method, headers: AUTH }));
      expect(response.status).toBe(405);
      expect(response.headers.allow).toBe("POST");
    }
  });

  it("refuses a browser Origin with 403, before looking at credentials", async () => {
    for (const headers of [{ ...AUTH, origin: "https://evil.example" }, { origin: "http://localhost:8787" }]) {
      expect((await handle(request({ headers, body: { jsonrpc: "2.0", id: 1, method: "tools/list" } }))).status).toBe(403);
    }
  });

  it("answers every request without a live token with 401 and the metadata link that starts sign-in, initialize included", async () => {
    const initialize = { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "x", version: "1" } } };
    const none = await handle(request({ body: initialize }));
    expect(none.status).toBe(401);
    expect(none.headers["www-authenticate"]).toBe('Bearer resource_metadata="http://localhost:8787/.well-known/oauth-protected-resource/mcp"');
    const wrong = await handle(request({ headers: { authorization: "Bearer stolen" }, body: initialize }));
    expect(wrong.status).toBe(401);
    expect(wrong.headers["www-authenticate"]).toBe('Bearer resource_metadata="http://localhost:8787/.well-known/oauth-protected-resource/mcp", error="invalid_token"');
  });

  it("refuses batches and non-JSON with 400, accepts notifications with 202, and logs no arguments", async () => {
    const { handle: fresh, logs } = await testHandler();
    expect((await fresh(request({ headers: AUTH, body: [{ jsonrpc: "2.0", id: 1, method: "tools/list" }] }))).status).toBe(400);
    expect((await fresh(request({ headers: AUTH, body: "{not json" }))).status).toBe(400);
    expect((await fresh(request({ headers: AUTH, body: { jsonrpc: "2.0", method: "notifications/initialized" } }))).status).toBe(202);
    await fresh(request({ headers: { ...AUTH, "mcp-protocol-version": "2025-06-18" }, body: { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "dates", arguments: { module: "B180" } } } }));
    expect(logs.at(-1)).toEqual({ endpoint: "personal", method: "tools/call", tool: "dates", status: 200, era: "legacy", ms: 0 });
    expect(JSON.stringify(logs)).not.toContain("B180");
  });

  it("logs a failed tool call's error code, and nothing of its arguments or text", async () => {
    const { handle: fresh, logs } = await testHandler();
    const headers = { ...AUTH, "mcp-protocol-version": "2025-06-18" };
    await fresh(request({ headers, body: { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "timetable", arguments: { module: "Statistikk" } } } }));
    await fresh(request({ headers, body: { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "dates", arguments: { kind: "klausur" } } } }));
    expect(logs).toEqual([
      { endpoint: "personal", method: "tools/call", tool: "timetable", status: 200, era: "legacy", error: "unknown_module", ms: 0 },
      { endpoint: "personal", method: "tools/call", tool: "dates", status: 200, era: "legacy", error: "invalid_argument", ms: 0 },
    ]);
    expect(JSON.stringify(logs)).not.toMatch(/Statistik|klausur/);
  });

  it("logs a method or tool it doesn't know as other or unknown, never the client's string", async () => {
    const { handle: fresh, logs } = await testHandler();
    const headers = { ...AUTH, "mcp-protocol-version": "2025-06-18" };
    await fresh(request({ headers, body: { jsonrpc: "2.0", id: 1, method: "secret/\nforged line", params: {} } }));
    await fresh(request({ headers, body: { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "steal_all_grades" } } }));
    await fresh(request({ method: "PROPFIND", headers }));
    expect(logs.map((entry) => [entry.method, entry.tool])).toEqual([["other", undefined], ["tools/call", "unknown"], ["other", undefined]]);
    expect(JSON.stringify(logs)).not.toMatch(/secret|forged|steal|PROPFIND/);
  });

  it("says no_data_yet when the student connected but nothing was uploaded", async () => {
    const { handle: empty } = await testHandler({ load: { kind: "none" } });
    const response = await empty(request({ headers: AUTH, body: { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "overview" } } }));
    expect(JSON.parse(JSON.parse(response.body).result.content[0].text).error.code).toBe("no_data_yet");
  });
});
