/**
 * Approving a sign-in in the app instead of typing a code (docs/connector.md › Approving in the app): the consent page offers it
 * for known clients, the app is shown the client as the page names it and answers, and the browser that opened the sign-in
 * finishes as a typed code would, or sends the client `access_denied` after Nein. The threats: `approvalThreats.test.ts`.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { D1Database } from "./d1Store";
import {
  appCall,
  authorizeQuery,
  CLAUDE_CALLBACK,
  cookieOf,
  form,
  json,
  linkDevice,
  openConsent,
  ORIGIN,
  pkce,
  redirectParams,
  request,
  testDatabase,
  testServer,
  tokenCall,
  toolCall,
  upload,
  type TestServer,
} from "./testing";
import { answerApproval, askApproval, openSignIn, tokenOf, waitPage } from "./testingApproval";

let db: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());
let server: TestServer;
beforeEach(() => {
  server = testServer(db);
});

const CODE_PROGRAM = "https://claude.ai/oauth/claude-code-client-metadata";
const program = () =>
  server.documents.set(CODE_PROGRAM, { kind: "ok", status: 200, body: JSON.stringify({ client_id: CODE_PROGRAM, redirect_uris: ["http://localhost/callback"], token_endpoint_auth_method: "none" }) });

describe("approving in the app", () => {
  it("finishes in the browser that opened the sign-in as a typed code would: the client's redirect with code, state and iss", async () => {
    const link = await linkDevice(server);
    expect((await upload(server, link)).status).toBe(200);
    const signIn = await openSignIn(server);
    const token = await tokenOf(server, signIn);
    const asked = await askApproval(server, link, token);
    expect([asked.status, json(asked)]).toEqual([200, { client: "claude.ai", kind: "web", to: null, expires_at: server.now() + 600_000, max_connections: 3, full: false }]);
    expect((await answerApproval(server, link, token, "yes")).status).toBe(204);

    const finished = await waitPage(server, signIn);
    expect(finished.status).toBe(302);
    expect(finished.headers.location?.startsWith(`${CLAUDE_CALLBACK}?`)).toBe(true);
    expect(finished.headers["referrer-policy"]).toBe("no-referrer");
    expect(finished.headers["set-cookie"]).toBe("__Host-sa-session=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0");
    const params = redirectParams(finished);
    expect([params.state, params.iss]).toEqual([signIn.pairing.state, ORIGIN]);
    const { pairing } = signIn;
    const tokens = await tokenCall(server, { grant_type: "authorization_code", code: params.code ?? "", client_id: pairing.clientId, redirect_uri: pairing.redirectUri, code_verifier: pairing.verifier });
    expect(tokens.status).toBe(200);
    // K came through: the assistant reads the snapshot the app sealed.
    const overview = json(await toolCall(server, json(tokens).access_token as string, "overview")) as { result: { isError?: boolean } };
    expect(overview.result.isError).toBeUndefined();
    // The new connection reaches the student as every new one does: marked new until the app acknowledges it.
    expect(json(await appCall(server, link, "GET", "/v1/link")).connections).toEqual([expect.objectContaining({ client: "claude.ai", kind: "web", new: true })]);
  });

  it("Nein sends the known client access_denied with its state, and the cookie goes", async () => {
    const link = await linkDevice(server);
    const signIn = await openSignIn(server);
    expect((await answerApproval(server, link, await tokenOf(server, signIn), "no")).status).toBe(204);
    const declined = await waitPage(server, signIn);
    expect(declined.status).toBe(302);
    expect(redirectParams(declined)).toEqual({ error: "access_denied", error_description: "Declined in the app.", state: signIn.pairing.state, iss: ORIGIN });
    expect(declined.headers["set-cookie"]).toContain("Max-Age=0");
    expect(json(await appCall(server, link, "GET", "/v1/link")).connections).toEqual([]);
  });

  it("a known client's program on the computer may be approved too, named as the page names it", async () => {
    program();
    const link = await linkDevice(server);
    const signIn = await openSignIn(server, pkce(CODE_PROGRAM, "http://localhost:49152/callback"));
    const token = await tokenOf(server, signIn);
    expect(json(await askApproval(server, link, token))).toMatchObject({ client: "claude.ai", kind: "local", to: null });
    expect((await answerApproval(server, link, token, "yes")).status).toBe(204);
    expect((await waitPage(server, signIn)).headers.location).toMatch(/^http:\/\/localhost:49152\/callback\?code=/);
  });

  it("a known client whose access goes to another host: the app is told where, as the page says it", async () => {
    server.documents.set("https://claude.ai/oauth/mcp-oauth-client-metadata", {
      kind: "ok",
      status: 200,
      body: JSON.stringify({ client_id: "https://claude.ai/oauth/mcp-oauth-client-metadata", redirect_uris: ["https://claude.com/api/mcp/auth_callback"], token_endpoint_auth_method: "none" }),
    });
    const link = await linkDevice(server);
    const signIn = await openSignIn(server, pkce(undefined, "https://claude.com/api/mcp/auth_callback"));
    expect(signIn.consent.body).toContain('<p class="by">Der Zugang geht an: claude.com</p>');
    expect(json(await askApproval(server, link, await tokenOf(server, signIn)))).toMatchObject({ client: "claude.ai", kind: "web", to: "claude.com" });
  });
});

describe("the switch (APPROVE_IN_APP)", () => {
  it("off, the consent page offers the code alone and its sign-in can't be waited for: an older app never gets the link", async () => {
    const off = testServer(db, undefined, { approveInApp: false });
    const { response, session } = await openConsent(off, authorizeQuery(pkce()));
    expect(response.status).toBe(200);
    expect(response.body).not.toContain("In der App bestätigen");
    expect(response.body).not.toContain("/authorize/wait");
    const sealed = session ?? "";
    const wait = await off.connector.fetch(request({ path: `/authorize/wait?session=${encodeURIComponent(sealed)}`, headers: { cookie: `__Host-sa-session=${cookieOf(sealed) ?? ""}` } }));
    expect(wait.status).toBe(400);
    expect(wait.body).not.toContain("<svg");
  });
});

describe("the wait page", () => {
  it("shows the QR code and the app's button, reloads itself every 3 s, every 10 s after 2 minutes, and writes nothing", async () => {
    const signIn = await openSignIn(server);
    const page = await waitPage(server, signIn);
    expect(page.status).toBe(200);
    expect(page.body).toContain(`<meta http-equiv="refresh" content="3;url=${signIn.wait.replace(/&/g, "&amp;")}">`);
    expect(page.body).toMatch(/<svg class="qr" role="img"/);
    expect(page.body).toContain("Wartet auf deine Antwort in der App");
    expect(page.body).not.toMatch(/<script/i);
    expect(page.headers["content-security-policy"]).toBe("default-src 'none'; style-src 'unsafe-inline'; form-action 'self' https://claude.ai; frame-ancestors 'none'; base-uri 'none'");
    server.advance(2 * 60_000);
    expect((await waitPage(server, signIn)).body).toContain('<meta http-equiv="refresh" content="10;url=');
  });

  it("opens the app by its scheme, on Android by an intent link that names the package", async () => {
    const signIn = await openSignIn(server);
    const token = await tokenOf(server, signIn);
    const android = await waitPage(server, signIn, { userAgent: "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36" });
    expect(android.body).toContain(`href="intent://approve/${token}#Intent;scheme=studiumautopilot;package=io.github.pdotwalt.studiumautopilot;end"`);
    const iphone = await waitPage(server, signIn, { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 19_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148" });
    expect(iphone.body).toContain(`href="studiumautopilot://approve/${token}"`);
  });

  it("leads back to the code form, which then works as ever", async () => {
    const link = await linkDevice(server);
    const signIn = await openSignIn(server);
    const post = (values: Record<string, string>) =>
      server.connector.fetch(
        request({ method: "POST", path: "/authorize", headers: { "content-type": "application/x-www-form-urlencoded", cookie: `__Host-sa-session=${cookieOf(signIn.session) ?? ""}` }, body: form(values) }),
      );
    const back = await post({ session: signIn.session });
    expect(back.status).toBe(200);
    expect(back.body).toContain('<label for="code">Oder mit dem Code aus der App</label>');
    expect(back.body).not.toContain("Der Code stimmt nicht");
    expect((await post({ session: signIn.session, code: link.code })).status).toBe(302);
  });
});

describe("the app's link opened in a browser", () => {
  it("names the client and opens the app; a token that ran out or isn't one is an expired sign-in", async () => {
    const signIn = await openSignIn(server);
    const token = await tokenOf(server, signIn);
    const page = await server.connector.fetch(request({ path: `/approve/${token}` }));
    expect(page.status).toBe(200);
    expect(page.body).toContain('<p class="host">claude.ai</p>');
    expect(page.body).toContain(`<a class="button" href="studiumautopilot://approve/${token}">In der App öffnen</a>`);
    for (const path of [`/approve/${token.slice(0, -2)}AA`, "/approve/nothing", "/approve/"]) {
      expect((await server.connector.fetch(request({ path }))).body).toContain("Diese Anmeldung ist abgelaufen");
    }
    server.advance(600_000);
    expect((await server.connector.fetch(request({ path: `/approve/${token}` }))).body).toContain("Diese Anmeldung ist abgelaufen");
  });
});
