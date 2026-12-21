/** Storage abuse guards: 64 KB snapshot cap, 3,000-link & 400 MB connector_full caps, fail-closed missing size, and IPv6 /64 bucketing. */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { d1Store, type D1Database, type D1Statement } from "./d1Store";
import {
  appCall,
  base64url,
  INVITE,
  linkDevice,
  request,
  testDatabase,
  testServer,
  upload,
  type TestServer,
} from "./testing";
import { IPV6 } from "./testingAttacks";

let db: D1Database;
let dispose: () => Promise<void>;
let server: TestServer;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());
beforeEach(() => {
  server = testServer(db);
});

const sealedLooking = (bytes: number) => {
  const b = new Uint8Array(randomBytes(bytes));
  b[0] = 1;
  return b;
};
const newLink = (target: TestServer, address = "192.0.2.1") =>
  target.connector.fetch(
    request({
      method: "POST",
      path: "/v1/link",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        invite: INVITE,
        key: base64url(randomBytes(32)),
        upload_secret: base64url(randomBytes(32)),
      }),
      address,
    }),
  );

function withSize(inner: D1Database, size: number | null): D1Database {
  type Wrapped = D1Statement & { raw: D1Statement };
  const wrap = (s: D1Statement): Wrapped => ({
    raw: s,
    bind: (...v) => wrap(s.bind(...v)),
    first: (() => s.first()) as D1Statement["first"],
    all: (async () => {
      const r = await s.all();
      return size === null ? { results: r.results } : { ...r, meta: { size_after: size } };
    }) as D1Statement["all"],
    run: () => s.run(),
  });
  return {
    prepare: (sql) => wrap(inner.prepare(sql)),
    batch: (stmts) => inner.batch(stmts.map((s) => (s as Wrapped).raw)),
  };
}

describe("storage caps and abuse limits", () => {
  it("enforces the 64 KB snapshot cap", async () => {
    const link = await linkDevice(server);
    expect((await appCall(server, link, "PUT", "/v1/snapshot", { bytes: sealedLooking(65_537) })).status).toBe(413);
    expect((await appCall(server, link, "PUT", "/v1/snapshot", { bytes: sealedLooking(65_536) })).status).toBe(200);
  });

  it("stops new links at 3,000 links, 400 MB, or missing size_after while letting existing links upload", async () => {
    const link = await linkDevice(server);
    await db.prepare("UPDATE totals SET links = 3000").run();
    expect((await newLink(server)).status).toBe(503);
    expect((await upload(server, link)).status).toBe(200);
    await server.connector.sweep();

    for (const size of [400 * 1024 * 1024, null]) {
      const full = testServer(db, undefined, { store: d1Store(withSize(db, size)) });
      expect((await newLink(full)).status).toBe(503);
    }
  });

  it("buckets IPv6 /64 as one client for per-address limits", async () => {
    const reg = (address: string) =>
      server.connector.fetch(
        request({
          method: "POST",
          path: "/register",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ redirect_uris: ["http://127.0.0.1/cb"] }),
          address,
        }),
      );
    const statuses: number[] = [];
    for (let i = 1; i <= 21; i++) statuses.push((await reg(IPV6(i))).status);
    expect(statuses.filter((s) => s === 201)).toHaveLength(20);
    expect(statuses.at(-1)).toBe(429);
    expect((await reg("2001:db8:1:3::1")).status).toBe(201);
  });
});
