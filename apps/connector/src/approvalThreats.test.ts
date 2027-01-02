/** App-approval security: DCR gets code-only, sealed token binding, single-answer, browser cookie binding, no Referer/log/D1 K leaks. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { LogEntry } from "@studium-autopilot/connector";
import type { D1Database } from "./d1Store";
import {
  appCall,
  authorizeQuery,
  base64url,
  dumpOf,
  json,
  linkDevice,
  openConsent,
  pkce,
  redirectParams,
  request,
  testDatabase,
  testServer,
  tokenCall,
  type TestServer,
} from "./testing";
import { answerApproval, askApproval, openSignIn, tokenOf, waitPage } from "./testingApproval";

let db: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());
let server: TestServer;
let logged: unknown[];
beforeEach(() => {
  logged = [];
  server = testServer(db, undefined, { log: (e: LogEntry) => void logged.push(e), alert: (l) => void logged.push(l) });
});

describe("in-app sign-in approval security", () => {
  it("blocks DCR clients from approval, rejects forged/foreign tokens, and hides plaintext in token", async () => {
    const reg = json(
      await server.connector.fetch(
        request({
          method: "POST",
          path: "/register",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ redirect_uris: ["https://phish.example/cb"] }),
        }),
      ),
    ).client_id as string;
    const { response } = await openConsent(server, authorizeQuery(pkce(reg, "https://phish.example/cb")));
    expect(response.body).not.toContain("/authorize/wait");

    const link = await linkDevice(server);
    const signIn = await openSignIn(server);
    const token = await tokenOf(server, signIn);
    expect(Buffer.from(token, "base64url").toString("latin1")).not.toMatch(/claude|approve/);
    const elsewhere = testServer(db, undefined, { pepper: new Uint8Array(32).fill(9) });
    const foreign = await tokenOf(elsewhere, await openSignIn(elsewhere));
    expect([
      (await askApproval(server, link, foreign)).status,
      (await answerApproval(server, link, foreign, "yes")).status,
    ]).toEqual([400, 400]);
  });

  it("answers once for the answering link only, binds wait page to browser cookie, and leaks no Referer/secret/K", async () => {
    const [mine, other] = [await linkDevice(server), await linkDevice(server)];
    const signIn = await openSignIn(server);
    const waiting = await openSignIn(server);
    const token = await tokenOf(server, signIn);

    // Body cannot override link_id; another link cannot answer after yes.
    const ans = await appCall(server, mine, "POST", "/v1/link/approval/answer", {
      body: JSON.stringify({ token, answer: "yes", key: base64url(mine.key), link_id: other.id }),
    });
    expect(ans.status).toBe(204);
    expect((await answerApproval(server, other, token, "yes")).status).toBe(409);

    // Only a browser on Windows is offered the app on its own computer.
    const offers = async (userAgent: string) =>
      (await waitPage(server, waiting, { userAgent })).body.includes("In der Windows-App öffnen");
    expect([
      await offers("Mozilla/5.0 (Windows NT 10.0; Win64; x64)"),
      await offers("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)"),
    ]).toEqual([true, false]);

    // Stranger cookie cannot finish; original browser finishes and gets authorization code.
    expect((await waitPage(server, signIn, { cookie: "other-nonce" })).status).toBe(400);
    const finished = await waitPage(server, signIn);
    expect(finished.status).toBe(302);
    expect(finished.headers["referrer-policy"]).toBe("no-referrer");
    const code = redirectParams(finished).code ?? "";
    expect(
      (
        await tokenCall(server, {
          grant_type: "authorization_code",
          code,
          client_id: signIn.pairing.clientId,
          redirect_uri: signIn.pairing.redirectUri,
          code_verifier: signIn.pairing.verifier,
        })
      ).status,
    ).toBe(200);
    expect(json(await appCall(server, mine, "GET", "/v1/link")).connections).toHaveLength(1);
    expect(json(await appCall(server, other, "GET", "/v1/link")).connections).toEqual([]);

    // No K in D1 approvals, no token/session/code in logs.
    const dump = await dumpOf(db, ["approvals"]);
    expect(dump).not.toContain(base64url(mine.key));
    const logText = JSON.stringify(logged);
    for (const secret of [token, signIn.session, code]) expect(logText).not.toContain(secret);
  });
});
