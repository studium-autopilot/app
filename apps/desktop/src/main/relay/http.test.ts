import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { RELAY_ORIGIN } from "../../../../mobile/src/services/relay/relayBackend";
import { mainRelayHttp, type NodeFetch } from "./http";

let server: Server;
let local: string;
const hits: { method: string; path: string; headers: IncomingHttpHeaders }[] = [];
const asked: string[] = [];

beforeEach(async () => {
  hits.length = 0;
  asked.length = 0;
  server = createServer((req, res) => {
    hits.push({ method: req.method ?? "", path: req.url ?? "", headers: req.headers });
    if (req.url === "/v1/sync/space") {
      res.writeHead(302, { location: "/v1/sync/files", "set-cookie": "a=1; Path=/" });
      return res.end();
    }
    if (req.url === "/v1/sync/challenge") return;
    if (req.url === "/v1/sync/join") {
      res.writeHead(200, { "content-type": "application/octet-stream" });
      for (let i = 0; i < 6; i++) res.write(new Uint8Array(1024 * 1024));
      return res.end();
    }
    res.writeHead(200, { "content-type": "application/json", "set-cookie": "b=2; Path=/" });
    res.end(JSON.stringify({ ok: true }));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  local = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`;
});
afterEach(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

const toLocal =
  (answeredFrom?: string): NodeFetch =>
  async (url, init) => {
    asked.push(url);
    const response = await fetch(url.replace(RELAY_ORIGIN, local), init);
    return Object.defineProperty(response, "url", { value: answeredFrom ?? url });
  };
const get = (path: string, timeoutMs = 5_000) => ({ method: "GET" as const, path, headers: {}, timeoutMs });

describe("relay HTTP allowlist and transport guards", () => {
  it("pins to RELAY_ORIGIN/v1/sync/, refuses redirects, cookies, Origin, foreign response URLs, timeouts and >5 MB bodies", async () => {
    const http = mainRelayHttp(toLocal());
    expect(RELAY_ORIGIN).toBe("https://mcp.studium-autopilot.de");
    expect((await http(get("files")))?.status).toBe(200);
    for (const bad of ["../connector/v1/upload", "files/../../x", "https://evil.example/v1/sync/files", ""]) {
      expect(await http(get(bad))).toBeNull();
    }
    expect(await http({ method: "POST", path: "space", headers: {}, body: "{}", timeoutMs: 5_000 })).toBeNull();
    expect(hits.map((h) => `${h.method} ${h.path}`)).toEqual(["GET /v1/sync/files", "POST /v1/sync/space"]);
    await http(get("files"));
    for (const hit of hits) {
      expect(hit.headers.cookie).toBeUndefined();
      expect(hit.headers.origin).toBeUndefined();
    }
    expect(await mainRelayHttp(toLocal("https://evil.example/v1/sync/files"))(get("files"))).toBeNull();
    expect(await mainRelayHttp(toLocal())(get("challenge", 200))).toBeNull();
    expect(await mainRelayHttp(toLocal())(get("join"))).toBeNull();
  });
});
