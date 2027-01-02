import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { IpcMain } from "electron";
import { afterEach, beforeEach, expect, it } from "vitest";
import { desktopConnectorHttp, type DesktopConnector } from "@studium-autopilot/bridge";
import { CONNECTOR_ORIGIN } from "@studium-autopilot/bridge/connector";
import { createLinkClient, MAX_TEXT_PACK_BYTES } from "@studium-autopilot/connector/client";
import { CHANNELS } from "../channels";
import { mainConnectorHttp } from "./connectorHttp";
import { registerIpc, type IpcDeps } from "./ipc";

type Handler = (event: unknown, ...args: unknown[]) => unknown;

let server: Server;
let local: string;
let answeredFrom: string | null;
const hits: { call: string; headers: IncomingHttpHeaders; bytes: number }[] = [];
const asked: string[] = [];

beforeEach(async () => {
  answeredFrom = null;
  hits.length = 0;
  asked.length = 0;
  server = createServer((request, response) => {
    let bytes = 0;
    request.on("data", (chunk: Buffer) => (bytes += chunk.length));
    request.on("end", () => {
      hits.push({ call: `${request.method} ${request.url}`, headers: request.headers, bytes });
      if (request.url === "/v1/moved") return response.writeHead(307, { location: "/v1/link" }).end();
      response.writeHead(200, { "content-type": "application/json", "set-cookie": "a=1; Path=/" });
      response.end(request.url === "/v1/huge" ? "x".repeat(300 * 1024) : "{}");
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  local = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterEach(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

/** The page's side over the real handler and its schema, each call crossing as a structured clone; the server stands in locally. */
function page(): DesktopConnector {
  const handlers = new Map<string, Handler>();
  const connector = mainConnectorHttp(async (url, init) => {
    asked.push(url);
    const response = await fetch(url.replace(CONNECTOR_ORIGIN, local), init);
    return Object.defineProperty(response, "url", { value: answeredFrom ?? url });
  });
  registerIpc(
    {
      handle: (channel: string, run: Handler) => handlers.set(channel, run),
      on: () => undefined,
    } as unknown as IpcMain,
    { connector } as Partial<IpcDeps> as IpcDeps,
  );
  return {
    send: async (request) =>
      structuredClone(
        await handlers.get(CHANNELS.connectorSend)?.(
          { senderFrame: { url: "app://studium/" } },
          structuredClone(request),
        ),
      ) as Awaited<ReturnType<DesktopConnector["send"]>>,
  };
}

const get = (path: string) => ({ method: "GET" as const, path, headers: {} });

it("carries every call of the app's client to the connector's one address, without a cookie or an origin", async () => {
  const client = createLinkClient(CONNECTOR_ORIGIN, desktopConnectorHttp(page()), true, true, true, true);
  const link = { linkId: "Ab_-".repeat(6), secret: "s".repeat(43) };
  const key = new Uint8Array(32);
  await client.challenge("open");
  await client.link({ key, secret: link.secret, proof: { challenge: "c", proof: { kind: "open", work: [1] } } });
  await client.newCode(link, key);
  await client.upload(link, new Uint8Array(65_536));
  await client.checked(link);
  await client.state(link);
  await client.endConnection(link, "g_-1");
  await client.acknowledge(link, "g_-1");
  await client.deck(link, "d_-1");
  await client.deleteDeck(link, "d_-1");
  await client.planChange(link, "p_-1");
  await client.deletePlanChange(link, "p_-1");
  await client.putText(link, new Uint8Array(MAX_TEXT_PACK_BYTES));
  await client.deleteText(link);
  await client.putCards(link, new Uint8Array(1_000_000));
  await client.deleteCards(link);
  await client.deleteLink(link);
  expect(hits.map((hit) => hit.call)).toEqual([
    "POST /v1/link/challenge",
    "POST /v1/link",
    "POST /v1/link/code",
    "PUT /v1/snapshot",
    "POST /v1/snapshot/checked",
    "GET /v1/link",
    "DELETE /v1/link/grant/g_-1",
    "POST /v1/link/grant/g_-1/acknowledge",
    "GET /v1/deck/d_-1",
    "DELETE /v1/deck/d_-1",
    "GET /v1/plan/p_-1",
    "DELETE /v1/plan/p_-1",
    "PUT /v1/text",
    "DELETE /v1/text",
    "PUT /v1/cards",
    "DELETE /v1/cards",
    "DELETE /v1/link",
  ]);
  expect(asked.every((url) => url.startsWith("https://mcp.studium-autopilot.de/v1/"))).toBe(true);
  expect(hits[12]).toMatchObject({
    bytes: MAX_TEXT_PACK_BYTES,
    headers: { authorization: `Bearer ${link.linkId}.${link.secret}`, "studium-autopilot-cards": "1" },
  });
  for (const { headers } of hits) expect([headers.cookie, headers.origin]).toEqual([undefined, undefined]);
});

it("refuses the sync relay's routes, any other place, foreign headers and oversized bodies before anything is sent", async () => {
  const { send } = page();
  for (const path of [
    "/v1/sync",
    "/v1/sync/files",
    "/v1/SYNC/files",
    "/v1/%73ync/files",
    "/v1/link/../sync/files",
    "/v1/link/%2e%2e/sync/files",
    "/v1\\sync\\files",
    "/v1//sync/files",
    "/v1/link?x=1",
    "/v1/link#x",
    "/v1/link\n",
    "/v1/",
    "/mcp",
    "//evil.example/v1/link",
    "@evil.example/v1/link",
    "https://evil.example/v1/link",
    "",
  ])
    await expect(send(get(path)), path).rejects.toThrow("bad path");
  for (const name of ["cookie", "origin", "host", "x-forwarded-for"])
    await expect(send({ ...get("/v1/link"), headers: { [name]: "x" } }), name).rejects.toThrow("bad headers");
  const put = { method: "PUT" as const, path: "/v1/text", headers: {} };
  await expect(send({ ...put, body: new Uint8Array(MAX_TEXT_PACK_BYTES + 1) })).rejects.toThrow("bad body");
  await expect(send({ ...put, body: "x".repeat(MAX_TEXT_PACK_BYTES + 1) })).rejects.toThrow("bad body");
  const extra = { ...get("/v1/link"), origin: "https://evil.example" };
  await expect(send(extra)).rejects.toThrow("bad request");
  expect(await desktopConnectorHttp({ send })({ ...get(""), url: "https://evil.example/v1/link" })).toBeNull();
  expect(asked).toEqual([]);
});

it("takes a redirect, an oversized answer and one from another address as no answer", async () => {
  const { send } = page();
  expect(await send(get("/v1/moved"))).toBeNull();
  expect(await send(get("/v1/huge"))).toBeNull();
  expect(hits.map((hit) => hit.call)).toEqual(["GET /v1/moved", "GET /v1/huge"]);
  answeredFrom = "https://evil.example/v1/link";
  expect(await send(get("/v1/link"))).toBeNull();
});
