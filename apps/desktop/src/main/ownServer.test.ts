import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:https";
import type { AddressInfo } from "node:net";
import type { IpcMain } from "electron";
import { afterEach, beforeEach, expect, it } from "vitest";
import type { DesktopMirror } from "@studium-autopilot/bridge";
import {
  basicAuthorization,
  desktopMirrorFetch,
  mirrorHttp,
  type MirrorRequest,
} from "@studium-autopilot/bridge/mirror";
import { CHANNELS } from "../channels";
import { registerIpc, type IpcDeps } from "./ipc";
import { TEST_CA } from "./mail/testing/fakeMailServer";
import { createOwnServer } from "./ownServer";
import { ownServerFetch } from "./ownServerFetch";
import { MIRROR_PASSWORD_KEY, rendererSecrets, type Vault } from "./store/secrets";

const OTHER = "https://other.example.org/ablage/";
const PLACEHOLDER = "sa-stored-password-1";
const SHA = "a".repeat(64);

const cert = (name: string) => readFileSync(new URL(`./mail/testing/certs/wronghost.${name}`, import.meta.url));

let server: Server;
/** The server's address; its certificate is for this name, from an authority only the tests know. */
let HOME: string;
/** The authorities Windows trusts. */
let trusted: string[];
/** What arrived: method and path, the login and the bytes that came before the end or the cut. */
let hits: { call: string; login: string; bytes: number; whole: boolean }[];
/** How the server ends the next request instead of answering it. */
let cut: "after the upload" | "in the upload" | "in the answer" | null;
let asked: string[];
let agrees: boolean;
let items: Map<string, string>;
let secrets: Vault;

beforeEach(async () => {
  [hits, asked, agrees, cut, items, trusted] = [[], [], true, null, new Map(), [TEST_CA]];
  server = createServer({ key: cert("key"), cert: cert("pem") }, (request, response) => {
    const login = Buffer.from((request.headers.authorization ?? "").slice(6), "base64").toString();
    const hit = { call: `${request.method} ${request.url}`, login, bytes: 0, whole: false };
    hits.push(hit);
    request.on("error", () => undefined);
    request.on("data", (chunk: Buffer) => {
      hit.bytes += chunk.length;
      if (cut === "in the upload") request.socket.destroy();
    });
    request.on("end", () => {
      hit.whole = true;
      if (cut === "after the upload") return request.socket.destroy();
      if (request.url?.endsWith("manifest.json")) {
        response.writeHead(200, { "content-length": "21" }).write('{"format":1,');
        return cut ? setTimeout(() => request.socket.destroy(), 20) : response.end('"n":"ü"}');
      }
      if (request.url?.includes("probe-moved")) return response.writeHead(307, { location: "/elsewhere" }).end();
      response
        .writeHead(200, { "content-length": request.method === "HEAD" ? "1234" : "0", "set-cookie": "a=1" })
        .end();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  HOME = `https://mail.example.org:${(server.address() as AddressInfo).port}/ablage/`;
});
afterEach(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

/** The page's side over the real handlers and their schemas, each call crossing as a structured clone. */
function page(): DesktopMirror {
  const vault: Vault = {
    get: async (key) => items.get(key) ?? null,
    set: async (key, value) => void items.set(key, value),
    delete: async (key) => void items.delete(key),
  };
  secrets = rendererSecrets(vault, PLACEHOLDER, async () => undefined);
  const ownServer = createOwnServer({
    fetch: ownServerFetch(
      () => trusted,
      (_host, _options, found) => found(null, [{ address: "127.0.0.1", family: 4 }]),
    ),
    vault,
    placeholder: PLACEHOLDER,
    ask: async (address) => (asked.push(address), agrees),
  });
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
  registerIpc(
    { handle: (name: string, run: never) => handlers.set(name, run), on: () => undefined } as unknown as IpcMain,
    { ownServer } as Partial<IpcDeps> as IpcDeps,
  );
  const call =
    (channel: string) =>
    async (...args: unknown[]) =>
      structuredClone(
        await handlers.get(channel)?.({ senderFrame: { url: "app://studium/" } }, ...structuredClone(args)),
      ) as never;
  return { confirm: call(CHANNELS.mirrorConfirm), send: call(CHANNELS.mirrorSend), abort: call(CHANNELS.mirrorAbort) };
}

/** As `services/mirror` asks, with the password the page has. */
const as = (mirror: DesktopMirror, password: string, address = HOME) =>
  mirrorHttp(address, async () => basicAuthorization("student", password), desktopMirrorFetch(mirror));

it("sends nothing to an address the student didn't confirm, and asks about each new one once", async () => {
  let mirror = page();
  expect(await as(mirror, "typed")({ method: "MKCOL", path: "" })).toBeNull();
  agrees = false;
  expect(await mirror.confirm(HOME)).toBe(false);
  expect(await as(mirror, "typed")({ method: "MKCOL", path: "" })).toBeNull();
  expect(hits).toEqual([]);

  agrees = true;
  expect(await mirror.confirm(HOME.replace("https", "HTTPS").slice(0, -1))).toBe(true);
  expect(await as(mirror, "typed")({ method: "MKCOL", path: "" })).toMatchObject({ status: 200 });
  expect(await as(mirror, "typed", OTHER)({ method: "MKCOL", path: "" })).toBeNull();
  expect(await as(mirror, "typed", new URL("/", HOME).href)({ method: "MKCOL", path: "" })).toBeNull();
  // The next start remembers it; "Server entfernen" forgets it.
  mirror = page();
  expect(await mirror.confirm(HOME)).toBe(true);
  expect(asked).toEqual([HOME, HOME]);
  await secrets.delete(MIRROR_PASSWORD_KEY);
  expect(await as(mirror, "typed")({ method: "MKCOL", path: "" })).toBeNull();
  expect(hits.map((hit) => [hit.call, hit.login])).toEqual([["MKCOL /ablage/studium-autopilot/", "student:typed"]]);
  for (const bad of ["http://dav.example.org/", "https://a@dav.example.org/", "https://dav.example.org/../x", "x"])
    expect(await mirror.confirm(bad), bad).toBe(false);
  expect(asked).toHaveLength(2);
});

it("puts the stored password in for the page, which never gets it", async () => {
  const mirror = page();
  await mirror.confirm(HOME);
  await secrets.set(MIRROR_PASSWORD_KEY, "geheim:ü");
  const shown = (await secrets.get(MIRROR_PASSWORD_KEY)) ?? "";
  expect(shown).toBe(PLACEHOLDER);
  await secrets.set(MIRROR_PASSWORD_KEY, shown);
  expect(await as(mirror, shown)({ method: "HEAD", path: `blobs/${SHA}` })).toEqual({
    status: 200,
    body: "",
    size: 1234,
  });
  expect(hits[0]?.login).toBe("student:geheim:ü");
  await expect(secrets.get("main.mirror-addresses")).rejects.toThrow();
  await expect(secrets.set("main.mirror-addresses", `["${OTHER}"]`)).rejects.toThrow();
});

it("sends only the app's own requests, and follows no redirect", async () => {
  const mirror = page();
  await mirror.confirm(HOME);
  const headers = { authorization: basicAuthorization("student", "typed") ?? "" };
  const send = (url: string, more = {}) => mirror.send(1, { method: "GET", url, headers: { ...headers, ...more } });
  for (const url of [
    `${HOME}private.txt`,
    `${HOME}studium-autopilot/../private.txt`,
    `${HOME}studium-autopilot/blobs/../../private.txt`,
    `${HOME}studium-autopilot/blobs/${SHA}?x=1`,
    "https://mail.example.org:444/ablage/studium-autopilot/manifest.json",
    `${OTHER}studium-autopilot/manifest.json`,
  ])
    expect(await send(url), url).toBeNull();
  await expect(send(`${HOME}studium-autopilot/`, { cookie: "a=1" })).rejects.toThrow("bad headers");
  expect(hits).toEqual([]);
  expect(await as(mirror, "typed")({ method: "GET", path: "probe-moved.txt" })).toBeNull();
  expect(hits).toHaveLength(1);
});

it("takes a home server's own authority once Windows trusts it, for the server's own name only", async () => {
  trusted = [];
  let mirror = page();
  await mirror.confirm(HOME);
  expect(await as(mirror, "typed")({ method: "MKCOL", path: "" })).toBeNull();
  trusted = [TEST_CA];
  mirror = page();
  const elsewhere = HOME.replace("mail.", "other.");
  await mirror.confirm(elsewhere);
  expect(await as(mirror, "typed", elsewhere)({ method: "MKCOL", path: "" })).toBeNull();
  expect(hits).toEqual([]);
  expect(await as(mirror, "typed")({ method: "MKCOL", path: "" })).toMatchObject({ status: 200 });
});

it("calls a request that was cut off no answer, wherever the line broke", async () => {
  const mirror = page();
  await mirror.confirm(HOME);
  const http = as(mirror, "typed");
  const upload: MirrorRequest = { method: "PUT", path: `blobs/${SHA}`, body: new Uint8Array(8_000_000) };
  for (cut of ["in the upload", "after the upload"] as const) expect(await http(upload), cut).toBeNull();
  expect(hits.map((hit) => [hit.whole, hit.bytes === 8_000_000])).toEqual([
    [false, false],
    [true, true],
  ]);
  // Half a manifest would read as one that names nothing.
  cut = "in the answer";
  expect(await http({ method: "GET", path: "manifest.json" })).toBeNull();
  cut = null;
  expect(await http({ method: "GET", path: "manifest.json" })).toEqual({ status: 200, body: '{"format":1,"n":"ü"}' });
  expect(await http(upload)).toMatchObject({ status: 200 });
});

it("stops a request the page stops", async () => {
  const mirror = page();
  await mirror.confirm(HOME);
  const stop = new AbortController();
  server.removeAllListeners("request");
  const arrived = new Promise<void>((resolve) => server.on("request", () => resolve()));
  const sent = as(mirror, "typed")({ method: "GET", path: "manifest.json", signal: stop.signal });
  await arrived;
  stop.abort();
  expect(await sent).toBeNull();
});
