/**
 * The main process's HTTP to the relay over Node's own fetch (the one Electron's main process has), against a local server standing
 * in for the relay's address: the address is the only one, a redirect is refused and its target never asked, no cookie and no
 * `Origin` (the relay refuses a browser's) go out, and an answer from elsewhere, past its time or over 5 MB counts as none.
 */
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { RELAY_ORIGIN } from "../../../../mobile/src/services/relay/relayBackend";
import { mainRelayHttp, type NodeFetch } from "./http";

interface Hit {
  method: string;
  path: string;
  headers: IncomingHttpHeaders;
}

let server: Server;
let local: string;
const hits: Hit[] = [];
const asked: string[] = [];

beforeEach(async () => {
  hits.length = 0;
  asked.length = 0;
  server = createServer((request, response) => {
    hits.push({ method: request.method ?? "", path: request.url ?? "", headers: request.headers });
    const path = request.url ?? "";
    if (path === "/v1/sync/space") {
      response.writeHead(302, { location: "/v1/sync/files", "set-cookie": "a=1; Path=/" });
      return response.end();
    }
    if (path === "/v1/sync/challenge") return; // never answers
    if (path === "/v1/sync/join") {
      response.writeHead(200, { "content-type": "application/octet-stream" });
      const chunk = new Uint8Array(1024 * 1024);
      let sent = 0;
      const more = () => {
        while (sent < 6 && response.write(chunk)) sent++;
        if (sent < 6) response.once("drain", more);
        else response.end();
      };
      return more();
    }
    response.writeHead(200, { "content-type": "application/json", "set-cookie": "b=2; Path=/" });
    response.end(JSON.stringify({ ok: true }));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  local = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`;
});
afterEach(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

/** Node's fetch to the local server as if it were the relay's address; `answeredFrom` gives the answer another address. */
const toLocal =
  (answeredFrom?: string): NodeFetch =>
  async (url, init) => {
    asked.push(url);
    const response = await fetch(url.replace(RELAY_ORIGIN, local), init);
    return Object.defineProperty(response, "url", { value: answeredFrom ?? url });
  };

const get = (path: string, timeoutMs = 5_000) => ({ method: "GET" as const, path, headers: {}, timeoutMs });

describe("the main process's HTTP to the relay", () => {
  it("asks the relay's address only, below /v1/sync/, and sends nothing for a path outside its routes", async () => {
    const http = mainRelayHttp(toLocal());
    expect((await http(get("files")))?.status).toBe(200);
    for (const path of ["../connector/v1/upload", "files/../../x", "https://evil.example/v1/sync/files", ""]) expect(await http(get(path))).toBeNull();
    expect(asked).toEqual([`${RELAY_ORIGIN}/v1/sync/files`]);
    expect(RELAY_ORIGIN).toBe("https://mcp.studium-autopilot.de");
  });

  it("refuses a redirect: no answer, and its target is never asked", async () => {
    const http = mainRelayHttp(toLocal());
    expect(await http({ method: "POST", path: "space", headers: {}, body: "{}", timeoutMs: 5_000 })).toBeNull();
    expect(hits.map((hit) => `${hit.method} ${hit.path}`)).toEqual(["POST /v1/sync/space"]);
  });

  it("keeps no cookie and sends no Origin", async () => {
    const http = mainRelayHttp(toLocal());
    await http(get("files"));
    await http({ method: "PUT", path: "label", headers: { authorization: "Bearer x" }, body: "y", timeoutMs: 5_000 });
    await http(get("files"));
    expect(hits).toHaveLength(3);
    for (const hit of hits) {
      expect(hit.headers.cookie).toBeUndefined();
      expect(hit.headers.origin).toBeUndefined();
    }
  });

  it("counts an answer from another address, one past its time and one over 5 MB as none", async () => {
    expect(await mainRelayHttp(toLocal("https://evil.example/v1/sync/files"))(get("files"))).toBeNull();
    const started = Date.now();
    expect(await mainRelayHttp(toLocal())(get("challenge", 300))).toBeNull();
    expect(Date.now() - started).toBeLessThan(3_000);
    expect(await mainRelayHttp(toLocal())(get("join"))).toBeNull();
  });
});
