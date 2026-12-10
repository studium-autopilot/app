/**
 * Malformed requests on every route (security re-review 17.11.2026, L). A request that throws answers 503 and logs an alert line,
 * so a throw that anyone can cause would wake whoever watches the alerts and hide a real outage among false ones. 1,684 odd
 * requests: bodies that aren't JSON or a form, broken percent-encoding, parameters twice, a 20 KB field, odd cookies and paths.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { D1Database } from "./d1Store";
import { linkDevice, request, testDatabase, testServer } from "./testing";

let db: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());

describe("odd requests", () => {
  it("never throw, on any route", async () => {
    const alerts: unknown[] = [];
    const server = testServer(db, undefined, { alert: (line) => alerts.push(line) });
    const link = await linkDevice(server);
    const bodies = ["", "{", "[]", "null", '{"key":1}', "a=%", "session=%E0%A4%A", `session=${"A".repeat(20_000)}&code=x`, "code=1&code=2", '{"redirect_uris":[1]}'];
    const types = ["application/json", "application/x-www-form-urlencoded", "text/plain"];
    const paths = [
      "/authorize",
      "/token",
      "/register",
      "/revoke",
      "/v1/link",
      "/v1/link/code",
      "/v1/snapshot",
      "/v1/snapshot/checked",
      `/v1/link/grant/${"A".repeat(22)}/acknowledge`,
      "/v1/link/grant/%00/acknowledge",
      "/mcp",
      "/open/mcp",
      "/.well-known/oauth-authorization-server",
      "/x",
    ];
    let calls = 0;
    for (const path of paths) {
      for (const method of ["GET", "POST", "PUT", "DELETE"]) {
        for (const body of bodies) {
          for (const type of types) {
            calls++;
            const headers = { "content-type": type, authorization: `Bearer ${link.credential}`, cookie: "__Host-sa-session=x; a" };
            await server.connector.fetch(request({ method, path, headers, body: method === "GET" ? "" : body }));
          }
        }
      }
    }
    for (const q of ["?client_id=%", "?client_id=c_AAAAAAAAAAAAAAAAAAAAAA&redirect_uri=x", "?state=a&state=b", `?client_id=${encodeURIComponent("https://claude.ai/x")}&redirect_uri=${"a".repeat(3000)}`]) {
      calls++;
      await server.connector.fetch(request({ path: `/authorize${q}` }));
    }
    expect(calls).toBe(1_684);
    expect(alerts).toEqual([]);
  }, 300_000);
});
