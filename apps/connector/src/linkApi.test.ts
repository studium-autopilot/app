/** The app's API: who may call it, what an upload must look like, its limits, the heartbeat and the connection list. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { MAX_SNAPSHOT_BYTES } from "@studium-autopilot/connector";
import type { D1Database } from "./d1Store";
import {
  appCall,
  base64url,
  connect,
  INVITE,
  json,
  linkDevice,
  request,
  testDatabase,
  testServer,
  upload,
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

describe("the app's API", () => {
  it("creates a link only with a 32-byte key and upload secret, and answers with the code and the connector URL", async () => {
    const post = (body: object) =>
      server.connector.fetch(
        request({
          method: "POST",
          path: "/v1/link",
          body: JSON.stringify({ invite: INVITE, ...body }),
          address: "198.51.100.20",
        }),
      );
    expect(
      (await post({ key: base64url(new Uint8Array(16)), upload_secret: base64url(new Uint8Array(32)) })).status,
    ).toBe(400);
    expect((await post({ key: base64url(new Uint8Array(32)) })).status).toBe(400);
    const created = await post({
      key: base64url(new Uint8Array(32)),
      upload_secret: base64url(new Uint8Array(32).fill(1)),
    });
    expect(created.status).toBe(201);
    expect(json(created)).toMatchObject({
      connector_url: "https://connector.example/mcp",
      max_connections: 3,
      code_expires_at: server.now() + 600_000,
    });
  });

  it("refuses a wrong credential (401), a deleted link (404) and any browser (403)", async () => {
    const link = await linkDevice(server);
    expect(
      (await appCall(server, { ...link, credential: `${link.id}.${"B".repeat(43)}` }, "GET", "/v1/link")).status,
    ).toBe(401);
    expect((await appCall(server, { ...link, credential: "nonsense" }, "GET", "/v1/link")).status).toBe(401);
    const browser = await server.connector.fetch(
      request({
        method: "GET",
        path: "/v1/link",
        headers: { authorization: `Bearer ${link.credential}`, origin: "https://evil.example" },
      }),
    );
    expect(browser.status).toBe(403);
    await appCall(server, link, "DELETE", "/v1/link");
    expect((await appCall(server, link, "GET", "/v1/link")).status).toBe(404);
  });

  it("takes a sealed snapshot of at most 256 KB, at most one a minute", async () => {
    const link = await linkDevice(server);
    expect((await appCall(server, link, "PUT", "/v1/snapshot", { bytes: new Uint8Array(10).fill(1) })).status).toBe(
      400,
    );
    expect((await appCall(server, link, "PUT", "/v1/snapshot", { bytes: new Uint8Array(100).fill(2) })).status).toBe(
      400,
    );
    expect(
      (await appCall(server, link, "PUT", "/v1/snapshot", { bytes: new Uint8Array(MAX_SNAPSHOT_BYTES + 1).fill(1) }))
        .status,
    ).toBe(413);
    expect((await upload(server, link)).status).toBe(200);
    const again = await upload(server, link);
    expect([again.status, again.headers["retry-after"]]).toEqual([429, "60"]);
    server.advance(60_000);
    expect((await upload(server, link)).status).toBe(200);
  });

  it("allows at most 50 uploads a day", async () => {
    const link = await linkDevice(server);
    const sealed = new Uint8Array(64).fill(3);
    sealed[0] = 1;
    for (let i = 0; i < 50; i++) {
      expect((await appCall(server, link, "PUT", "/v1/snapshot", { bytes: sealed })).status).toBe(200);
      server.advance(61_000);
    }
    expect((await appCall(server, link, "PUT", "/v1/snapshot", { bytes: sealed })).status).toBe(429);
  }, 30_000);

  it("a heartbeat moves checked and the deletion date, and lists the connections", async () => {
    const link = await linkDevice(server);
    await upload(server, link);
    await connect(server, link.code);
    server.advance(3_600_000);
    const beat = json(await appCall(server, link, "POST", "/v1/snapshot/checked"));
    expect(beat).toMatchObject({ checked: server.now(), connections: [{ client: "claude.ai", new: true }] });
    const described = json(await appCall(server, link, "GET", "/v1/link"));
    expect(described).toMatchObject({
      checked: server.now(),
      deleted_after: server.now() + 30 * 86_400_000,
      connections: [{ client: "claude.ai", new: true }],
    });
  });

  it("limits new links per address", async () => {
    const post = () =>
      server.connector.fetch(
        request({
          method: "POST",
          path: "/v1/link",
          body: JSON.stringify({
            invite: INVITE,
            key: base64url(new Uint8Array(32)),
            upload_secret: base64url(new Uint8Array(32)),
          }),
          address: "203.0.113.50",
        }),
      );
    const statuses: number[] = [];
    for (let i = 0; i < 21; i++) statuses.push((await post()).status);
    expect(statuses.at(-1)).toBe(429);
  });
});
