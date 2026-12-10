/**
 * The app's side of approving a sign-in (`@studium-autopilot/connector/client`) against the real connector: the token read from
 * the link the app was opened with, the request read as the app reads it, the answer, and every refusal as the `Call` the app's
 * screens tell apart (docs/connector.md › Approving in the app).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { approvalTokenOf, createLinkClient, type AppHttp, type Credential } from "@studium-autopilot/connector/client";
import type { D1Database } from "./d1Store";
import { connect, linkDevice, newCode, ORIGIN, request, testDatabase, testServer, type TestServer } from "./testing";
import { openSignIn, tokenOf, waitPage } from "./testingApproval";

let db: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());

const httpOf =
  (server: TestServer): AppHttp =>
  async ({ method, url, headers, body }) => {
    const answer = await server.connector.fetch(request({ method, path: url.slice(ORIGIN.length), headers, ...(typeof body === "string" ? { body } : {}) }));
    const retry = answer.headers["retry-after"];
    return { status: answer.status, body: answer.body, retryAfter: retry ? Number(retry) : null };
  };

/** A link as the test helpers make it, with the app's client and credential for it. */
async function linked(server: TestServer) {
  const link = await linkDevice(server);
  const [linkId = "", secret = ""] = link.credential.split(".");
  const credential: Credential = { linkId, secret };
  return { client: createLinkClient(ORIGIN, httpOf(server), true, true), key: link.key, credential, link };
}

describe("the app approving a sign-in", () => {
  it("reads the token from the universal link and the scheme's, reads the request, and its Ja finishes the browser's sign-in", async () => {
    const server = testServer(db);
    const { client, key, credential } = await linked(server);
    const signIn = await openSignIn(server);
    const token = await tokenOf(server, signIn);
    for (const link of [`${ORIGIN}/approve/${token}`, `studiumautopilot://approve/${token}`, `studiumautopilot:///approve/${token}/`]) expect(approvalTokenOf(link, ORIGIN)).toBe(token);
    for (const link of [`https://example.org/approve/${token}`, `${ORIGIN}/approve/${token}?x=1`, `${ORIGIN}/authorize/wait`, `studiumautopilot://ki-bestaetigen/${token}`]) {
      expect(approvalTokenOf(link, ORIGIN)).toBeNull();
    }
    expect(await client.approval(credential, token)).toEqual({
      kind: "ok",
      value: { client: "claude.ai", kind: "web", to: null, expiresAt: server.now() + 600_000, maxConnections: 3, full: false },
    });
    expect(await client.answerApproval(credential, token, key)).toEqual({ kind: "ok", value: null });
    expect((await waitPage(server, signIn)).status).toBe(302);
  });

  it("Nein ends the sign-in", async () => {
    const server = testServer(db);
    const { client, credential } = await linked(server);
    const signIn = await openSignIn(server);
    expect(await client.answerApproval(credential, await tokenOf(server, signIn), null)).toEqual({ kind: "ok", value: null });
    expect((await waitPage(server, signIn)).headers.location).toContain("error=access_denied");
  });

  it("tells apart what the screens word: answered, full, expired, no token of this server, the day's codes, the link gone", async () => {
    const server = testServer(db);
    const { client, key, credential, link } = await linked(server);
    const refused = (error: string, status: number) => ({ kind: "refused", status, error, retryAfter: null });
    const answered = await tokenOf(server, await openSignIn(server));
    await client.answerApproval(credential, answered, null);
    expect(await client.approval(credential, answered)).toEqual(refused("answered", 409));
    expect(await client.answerApproval(credential, answered, key)).toEqual(refused("answered", 409));
    expect(await client.approval(credential, "A".repeat(80))).toEqual(refused("invalid_request", 400));

    for (let i = 0; i < 2; i++) await connect(server, i === 0 ? link.code : await newCode(server, link));
    const late = await tokenOf(server, await openSignIn(server));
    await connect(server, await newCode(server, link));
    expect(await client.approval(credential, late)).toMatchObject({ kind: "ok", value: { full: true } });
    expect(await client.answerApproval(credential, late, key)).toEqual(refused("full", 409));
    server.advance(600_000);
    expect(await client.approval(credential, late)).toEqual(refused("expired", 410));

    await db.prepare("UPDATE links SET codes_today = 20 WHERE id = ?").bind(credential.linkId).run();
    expect(await client.answerApproval(credential, await tokenOf(server, await openSignIn(server)), null)).toEqual({ kind: "limited", retryAfter: 3600 });
    expect((await client.deleteLink(credential)).kind).toBe("ok");
    expect(await client.approval(credential, await tokenOf(server, await openSignIn(server)))).toEqual({ kind: "gone" });
  });
});
