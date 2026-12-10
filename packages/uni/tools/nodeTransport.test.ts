// Node only (local HTTP server, temp files): the canary's transport on Node's real fetch keeps the transport contract.
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { TransportRequest } from "../src/http/transport";
import { createNodeTransport } from "./nodeTransport";

let server: Server;
let base = "";
const folder = mkdtempSync(join(tmpdir(), "uni-node-transport-"));

function handle(request: IncomingMessage, response: ServerResponse): void {
  let body = "";
  request.on("data", (chunk: Buffer) => (body += chunk.toString("utf8")));
  request.on("end", () => {
    const path = request.url ?? "/";
    const cookie = request.headers.cookie ?? "";
    if (path === "/start") {
      response.writeHead(302, { location: "/next", "set-cookie": ["step=1; Path=/", "other=2; Path=/elsewhere"] });
    } else if (path === "/next" || path === "/elsewhere") {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      response.write(`cookie=${cookie}`);
    } else if (path === "/post") {
      response.writeHead(303, { location: "/echo" });
    } else if (path === "/keep") {
      response.writeHead(307, { location: "/echo" });
    } else if (path === "/echo") {
      response.writeHead(200, { "content-type": "text/plain" });
      response.write(`${request.method} ${body} ${request.headers["content-type"] ?? "-"}`);
    } else if (path === "/big") {
      response.writeHead(200, { "content-type": "text/plain" });
      response.write("x".repeat(5000));
    } else if (path === "/file") {
      response.writeHead(200, { "content-type": "application/pdf" });
      response.write("%PDF-1.7 test");
    } else {
      response.writeHead(404);
    }
    response.end();
  });
}

beforeAll(async () => {
  server = createServer(handle);
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", () => ready()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise<void>((closed) => server.close(() => closed()));
  rmSync(folder, { recursive: true, force: true });
});

const request = (path: string, change: Partial<TransportRequest> = {}): TransportRequest => ({
  url: `${base}${path}`, method: "GET", headers: {}, body: null, redirect: "follow", timeoutMs: 5000, maxBytes: 100_000, signal: null, ...change,
});

describe("createNodeTransport", () => {
  it("follows redirects with the cookies of every hop and reports the final URL", async () => {
    const transport = createNodeTransport();
    const page = await transport.text(request("/start"));
    expect([page.status, page.url, page.body]).toEqual([200, `${base}/next`, "cookie=step=1"]);
    expect((await transport.text(request("/elsewhere"))).body).toBe("cookie=other=2; step=1");
    await transport.clearCookies(["127.0.0.1"]);
    expect((await transport.text(request("/elsewhere"))).body).toBe("cookie=");
  });

  it("returns a manual redirect with its Location", async () => {
    const page = await createNodeTransport().text(request("/start", { redirect: "manual" }));
    expect([page.status, page.headers.location, page.url]).toEqual([302, "/next", `${base}/start`]);
  });

  it("turns 303 into a GET without body and keeps method and body on 307", async () => {
    const transport = createNodeTransport();
    const form = { method: "POST" as const, body: "a=1", headers: { "content-type": "application/x-www-form-urlencoded" } };
    expect((await transport.text(request("/post", form))).body).toBe("GET  -");
    expect((await transport.text(request("/keep", form))).body).toBe("POST a=1 application/x-www-form-urlencoded");
  });

  it("stops reading past maxBytes and streams downloads to the file", async () => {
    const transport = createNodeTransport();
    await expect(transport.text(request("/big", { maxBytes: 1000 }))).rejects.toMatchObject({ kind: "too-large" });
    const destination = join(folder, "file.pdf");
    const file = await transport.download({ ...request("/file"), destination });
    expect([file.status, file.bytes, readFileSync(destination, "utf8")]).toEqual([200, 13, "%PDF-1.7 test"]);
  });

  it("reports unreachable hosts as network errors without the URL", async () => {
    const error = await createNodeTransport().text(request("", { url: "http://127.0.0.1:1/x?token=SECRET" })).catch((e: unknown) => e);
    expect(error).toMatchObject({ kind: "network", host: "127.0.0.1" });
    expect(String(error)).not.toContain("SECRET");
  });
});
