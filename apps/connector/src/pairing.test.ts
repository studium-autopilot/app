/** Pairing code security: single-use, 10-min expiry, 3-grant cap, browser session cookie & CSP binding, and new-connection acknowledgement. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { D1Database } from "./d1Store";
import {
  appCall,
  authorizeQuery,
  connect,
  json,
  linkDevice,
  newCode,
  openConsent,
  pkce,
  redirectParams,
  submitCode,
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

async function consent() {
  const pairing = pkce();
  const { session, response } = await openConsent(server, authorizeQuery(pairing));
  return { session: session as string, response, pairing };
}

describe("pairing code and browser session security", () => {
  it("enforces single-use, lenient Crockford input, 10-minute expiry, and replacement by new code", async () => {
    const link = await linkDevice(server);
    const typed = link.code.toLowerCase().replace(/-/g, " ").replace(/0/g, "o").replace(/1/g, "l");
    expect(redirectParams(await submitCode(server, (await consent()).session, typed)).code).toEqual(expect.any(String));
    expect((await submitCode(server, (await consent()).session, link.code)).body).toContain("Der Code stimmt nicht");

    const second = await newCode(server, link);
    const third = await newCode(server, link);
    expect((await submitCode(server, (await consent()).session, second)).body).toContain("Der Code stimmt nicht");
    server.advance(10 * 60_000 + 1);
    expect((await submitCode(server, (await consent()).session, third)).body).toContain("Der Code stimmt nicht");
  });

  it("caps at 6 grants, binds sign-in to the browser cookie with strict CSP, and marks new connections until acknowledged", async () => {
    const link = await linkDevice(server);
    const { session, response } = await consent();
    expect(response.headers["x-frame-options"]).toBe("DENY");
    expect(response.headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(response.headers["set-cookie"]).toMatch(/^__Host-sa-session=.*; Secure; HttpOnly; SameSite=Strict/);
    expect((await submitCode(server, session, link.code, "other-browser-cookie")).body).toContain(
      "gehört zu einem anderen Browser",
    );

    for (let i = 0; i < 6; i++) await connect(server, i === 0 ? link.code : await newCode(server, link));
    const seventh = await newCode(server, link);
    expect((await submitCode(server, (await consent()).session, seventh)).status).toBe(400);

    const listed = json(await upload(server, link)).connections as { id: string; new?: boolean }[];
    expect(listed).toHaveLength(6);
    expect(listed[0]?.new).toBe(true);
    expect((await appCall(server, link, "POST", `/v1/link/grant/${listed[0]!.id}/acknowledge`)).status).toBe(204);
    expect((await appCall(server, link, "DELETE", `/v1/link/grant/${listed[1]!.id}`)).status).toBe(204);
    expect(redirectParams(await submitCode(server, (await consent()).session, seventh)).code).toEqual(
      expect.any(String),
    );
  });
});
