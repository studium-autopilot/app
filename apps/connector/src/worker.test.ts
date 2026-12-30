/**
 * The Worker entries around the connector: production (`worker.ts`) and dev (`dev.ts`) as `wrangler.toml` names them, the
 * request adapter's caps, the missing secret, the demo token only in dev, and the public endpoint answering without a token.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import wranglerToml from "../wrangler.toml?raw";
import type { D1Database } from "./d1Store";
import dev from "./dev";
import { testDatabase } from "./testing";
import production from "./worker";

let db: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());

const PEPPER = "ZGV2LW9ubHktcGVwcGVyLW5vdC1hLXNlY3JldC0wMDE";
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`http://localhost:8787${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2025-06-18",
      ...headers,
    },
    body: JSON.stringify(body),
  });
const call = (name: string, args: Record<string, unknown> = {}) => ({
  jsonrpc: "2.0",
  id: 1,
  method: "tools/call",
  params: { name, arguments: args },
});
const initialize = {
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } },
};

/** A section of wrangler.toml up to the next one. */
const section = (name: string) =>
  (name === "" ? wranglerToml : wranglerToml.slice(wranglerToml.indexOf(`[${name}]`))).split(/^\[/m)[
    name === "" ? 0 : 1
  ] ?? "";

describe("the Worker", () => {
  it("runs worker.ts in production and dev.ts only in the dev environment; production's pepper is no var", () => {
    expect(/^main = "src\/worker\.ts"$/m.test(section(""))).toBe(true);
    expect(/^main = "src\/dev\.ts"$/m.test(section("env.dev"))).toBe(true);
    // The relay's switch and nothing else: a secret belongs in `wrangler secret`, never in this public file.
    expect(section("vars").match(/^\s*[\w."-]+\s*=.*$/gm)).toEqual(['SYNC_RELAY = "on"']);
    expect(section("env.dev.vars")).toMatch(/^PEPPER = /m);
  });

  it("serves nothing without a 32-byte pepper", async () => {
    for (const env of [{ DB: db }, { DB: db, PEPPER: "short" }]) {
      expect((await production.fetch(post("/mcp", initialize), env)).status).toBe(503);
    }
  });

  it("answers the demo token with 401 in production and with the demo student in dev", async () => {
    const env = { DB: db, PEPPER };
    const refused = await production.fetch(post("/mcp", initialize, { authorization: "Bearer dev" }), env);
    expect(refused.status).toBe(401);
    expect(refused.headers.get("www-authenticate")).toContain(
      'resource_metadata="http://localhost:8787/.well-known/oauth-protected-resource/mcp"',
    );
    const served = await dev.fetch(post("/mcp", call("overview", { days: 2 }), { authorization: "Bearer dev" }), env);
    const result = ((await served.json()) as { result: { structuredContent: { days: unknown[] } } }).result;
    expect(result.structuredContent.days).toHaveLength(2);
  });

  it("answers /open/mcp without a token: central dates and the canteen (dev's fixtures, never the real feed)", async () => {
    const env = { DB: db, PEPPER };
    const listed = (await (
      await dev.fetch(post("/open/mcp", { jsonrpc: "2.0", id: 1, method: "tools/list" }), env)
    ).json()) as { result: { tools: { name: string }[] } };
    expect(listed.result.tools.map((tool) => tool.name)).toEqual(["timetable", "dates", "mensa"]);
    const dates = (await (
      await dev.fetch(post("/open/mcp", call("dates", { kind: "exam", days: 180 })), env)
    ).json()) as { result: { structuredContent: { as_of: { source: string }; dates: { kind: string }[] } } };
    expect(dates.result.structuredContent.as_of.source).toBe("central");
    expect(dates.result.structuredContent.dates.length).toBeGreaterThan(0);
    expect(dates.result.structuredContent.dates.every((row) => row.kind === "exam")).toBe(true);
    const mensa = (await (await dev.fetch(post("/open/mcp", call("mensa")), env)).json()) as {
      result: { isError?: boolean; content: { text: string }[] };
    };
    expect(mensa.result.content[0]?.text).toMatch(/"meals"|"code":"not_available"/);
  });

  it("refuses a body over its cap before reading on", async () => {
    const env = { DB: db, PEPPER };
    const big = new Request("http://localhost:8787/mcp", {
      method: "POST",
      body: "x".repeat(70_000),
      headers: { authorization: "Bearer dev" },
    });
    expect((await production.fetch(big, env)).status).toBe(413);
  });

  it("knows no other path", async () => {
    expect((await production.fetch(new Request("http://localhost:8787/"), { DB: db, PEPPER })).status).toBe(404);
  });
});
