/**
 * The threats to approving a sign-in in the app (docs/connector.md › Approving in the app › What it defends): a phishing page
 * that wants one tap for its own sign-in, a request answered twice or by another link, a browser other than the one that opened
 * the sign-in, an answer after the sign-in ran out, and the request leaking through the Referer, the log or a copy of D1.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { LogEntry } from "@studium-autopilot/connector";
import type { D1Database } from "./d1Store";
import {
  appCall,
  authorizeQuery,
  base64url,
  connect,
  cookieOf,
  dumpOf,
  json,
  linkDevice,
  newCode,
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
  server = testServer(db, undefined, { log: (entry: LogEntry) => void logged.push(entry), alert: (line) => void logged.push(line) });
});

const register = async () =>
  json(await server.connector.fetch(request({ method: "POST", path: "/register", headers: { "content-type": "application/json" }, body: JSON.stringify({ redirect_uris: ["https://phish.example/cb"] }) })))
    .client_id as string;

describe("a phishing page", () => {
  it("that registered itself gets the code form alone: no approval in the app, no request, no wait page", async () => {
    const pairing = pkce(await register(), "https://phish.example/cb");
    const { response, session } = await openConsent(server, authorizeQuery(pairing));
    expect(response.body).toContain('<p class="host">unbekanntes Programm: phish.example</p>');
    expect(response.body).not.toContain("In der App bestätigen");
    expect(response.body).not.toContain("/authorize/wait");
    // Even from the browser that opened it, with its cookie: there is no request to wait for.
    const headers = { cookie: `__Host-sa-session=${cookieOf(session ?? "") ?? ""}` };
    const waited = await server.connector.fetch(request({ path: `/authorize/wait?session=${encodeURIComponent(session ?? "")}`, headers }));
    expect(waited.body).toContain("Diese Anmeldung ist abgelaufen");
  });

  it("can't hand the app a request of its own making: a token is the server's seal, and one of another server is none", async () => {
    const link = await linkDevice(server);
    const signIn = await openSignIn(server);
    const token = await tokenOf(server, signIn);
    const elsewhere = testServer(db, undefined, { pepper: new Uint8Array(32).fill(9) });
    const foreign = await tokenOf(elsewhere, await openSignIn(elsewhere));
    for (const bad of [foreign, `${token.slice(0, 30)}${token.slice(31)}A`, "A".repeat(60), 42]) {
      expect([(await askApproval(server, link, bad as string)).status, (await answerApproval(server, link, bad as string, "yes")).status]).toEqual([400, 400]);
    }
  });

  it("the token names nothing readable: no client, no request id, no session", async () => {
    const signIn = await openSignIn(server);
    const opened = Buffer.from(await tokenOf(server, signIn), "base64url").toString("latin1");
    expect(opened).not.toContain("claude");
    expect(opened).not.toContain("approve");
  });
});

describe("a request", () => {
  it("is answered once: again by the same link, by another link, and after the browser took it, 409 answered, counted once", async () => {
    const [mine, other] = [await linkDevice(server), await linkDevice(server)];
    const signIn = await openSignIn(server);
    const token = await tokenOf(server, signIn);
    expect((await answerApproval(server, mine, token, "yes")).status).toBe(204);
    expect(json(await answerApproval(server, mine, token, "yes"))).toEqual({ error: "answered" });
    expect([(await answerApproval(server, other, token, "yes")).status, (await answerApproval(server, other, token, "no")).status]).toEqual([409, 409]);
    expect((await askApproval(server, other, token)).status).toBe(409);
    expect((await waitPage(server, signIn)).status).toBe(302);
    expect((await answerApproval(server, mine, token, "yes")).status).toBe(409);
    // The browser that finished can't finish again: its cookie went, and the yes is taken.
    expect((await waitPage(server, signIn)).body).toContain("Diese Anmeldung ist abgelaufen");
    // Only the answer that went in counts as a code of the day (the link's own first code counts 1); a repeat writes nothing.
    const codes = await db.prepare("SELECT id, codes_today FROM links WHERE id IN (?, ?)").bind(mine.id, other.id).all<{ id: string; codes_today: number }>();
    expect(Object.fromEntries(codes.results.map((row) => [row.id, row.codes_today]))).toEqual({ [mine.id]: 2, [other.id]: 1 });
  });

  it("is approved for the link that answers, never another: the body can't name one, and the grant is that link's", async () => {
    const [mine, other] = [await linkDevice(server), await linkDevice(server)];
    const signIn = await openSignIn(server);
    const token = await tokenOf(server, signIn);
    const answer = await appCall(server, mine, "POST", "/v1/link/approval/answer", { body: JSON.stringify({ token, answer: "yes", key: base64url(mine.key), link_id: other.id }) });
    expect(answer.status).toBe(204);
    const code = redirectParams(await waitPage(server, signIn)).code ?? "";
    const { pairing } = signIn;
    expect((await tokenCall(server, { grant_type: "authorization_code", code, client_id: pairing.clientId, redirect_uri: pairing.redirectUri, code_verifier: pairing.verifier })).status).toBe(200);
    expect(json(await appCall(server, mine, "GET", "/v1/link")).connections).toHaveLength(1);
    expect(json(await appCall(server, other, "GET", "/v1/link")).connections).toEqual([]);
    expect((await server.connector.fetch(request({ method: "POST", path: "/v1/link/approval/answer", headers: { "content-type": "application/json" }, body: JSON.stringify({ token, answer: "yes" }) }))).status).toBe(401);
  });

  it("finishes only in the browser that opened the sign-in: another cookie gets the expired page and leaves the yes for it", async () => {
    const link = await linkDevice(server);
    const signIn = await openSignIn(server);
    expect((await answerApproval(server, link, await tokenOf(server, signIn), "yes")).status).toBe(204);
    for (const cookie of ["someone-elses-nonce", ""]) {
      const stranger = await waitPage(server, signIn, { cookie });
      expect([stranger.status, stranger.headers.location]).toEqual([400, undefined]);
      expect(stranger.body).toContain("gehört zu einem anderen Browser");
    }
    expect((await waitPage(server, signIn)).status).toBe(302);
  });

  it("runs out with its sign-in after 10 minutes: no answer is taken then, and the wait page is over", async () => {
    const link = await linkDevice(server);
    const signIn = await openSignIn(server);
    const token = await tokenOf(server, signIn);
    server.advance(600_000);
    expect(json(await askApproval(server, link, token))).toEqual({ error: "expired" });
    expect((await answerApproval(server, link, token, "yes")).status).toBe(410);
    expect((await waitPage(server, signIn)).body).toContain("Diese Anmeldung ist abgelaufen");
    expect(await db.prepare("SELECT COUNT(*) AS n FROM approvals WHERE link_id = ?").bind(link.id).first()).toEqual({ n: 0 });
  });

  it("isn't approved while every place of the link is taken: the app is told, and a yes is refused", async () => {
    const link = await linkDevice(server);
    for (let i = 0; i < 3; i++) await connect(server, i === 0 ? link.code : await newCode(server, link));
    const token = await tokenOf(server, await openSignIn(server));
    expect(json(await askApproval(server, link, token))).toMatchObject({ max_connections: 3, full: true });
    expect(json(await answerApproval(server, link, token, "yes"))).toEqual({ error: "full" });
    expect((await answerApproval(server, link, token, "no")).status).toBe(204);
  });

  it("counts as one of the link's 20 pairing codes of the day, so a credential can't write without bound", async () => {
    const link = await linkDevice(server);
    await db.prepare("UPDATE links SET codes_today = 20 WHERE id = ?").bind(link.id).run();
    const token = await tokenOf(server, await openSignIn(server));
    const limited = await answerApproval(server, link, token, "yes");
    expect([limited.status, limited.headers["retry-after"]]).toEqual([429, "3600"]);
    expect(await db.prepare("SELECT COUNT(*) AS n FROM approvals WHERE link_id = ?").bind(link.id).first()).toEqual({ n: 0 });
  });

  it("is one per link: the link's next answer replaces it, and deleting the link deletes it", async () => {
    const link = await linkDevice(server);
    for (let i = 0; i < 3; i++) expect((await answerApproval(server, link, await tokenOf(server, await openSignIn(server)), i === 1 ? "no" : "yes")).status).toBe(204);
    expect(await db.prepare("SELECT COUNT(*) AS n FROM approvals WHERE link_id = ?").bind(link.id).first()).toEqual({ n: 1 });
    expect((await appCall(server, link, "DELETE", "/v1/link")).status).toBe(204);
    expect(await db.prepare("SELECT COUNT(*) AS n FROM approvals WHERE link_id = ?").bind(link.id).first()).toEqual({ n: 0 });
  });
});

describe("what leaks", () => {
  it("no page or redirect of it sends a Referer, and the log names no token, session or code", async () => {
    const link = await linkDevice(server);
    const signIn = await openSignIn(server);
    const token = await tokenOf(server, signIn);
    const pages = [signIn.consent, await waitPage(server, signIn), await server.connector.fetch(request({ path: `/approve/${token}` }))];
    await answerApproval(server, link, token, "yes");
    const finished = await waitPage(server, signIn);
    for (const response of [...pages, finished]) expect(response.headers["referrer-policy"]).toBe("no-referrer");
    for (const page of pages) expect(page.body).toContain('<meta name="referrer" content="no-referrer">');
    const log = JSON.stringify(logged);
    for (const secret of [token, signIn.session, new URL(finished.headers.location ?? "").searchParams.get("code") ?? "x"]) expect(log).not.toContain(secret);
  });

  it("a copy of D1 holds no K after a yes, before and after the browser took it", async () => {
    const link = await linkDevice(server);
    const signIn = await openSignIn(server);
    await answerApproval(server, link, await tokenOf(server, signIn), "yes");
    const forms = [base64url(link.key), Buffer.from(link.key).toString("latin1")];
    for (const dump of [await dumpOf(db, ["approvals"]), (await waitPage(server, signIn), await dumpOf(db, ["approvals"]))]) {
      for (const form of forms) expect(dump).not.toContain(form);
    }
    expect(await db.prepare("SELECT answer, wrapped FROM approvals WHERE link_id = ?").bind(link.id).first()).toEqual({ answer: "used", wrapped: null });
  });
});
