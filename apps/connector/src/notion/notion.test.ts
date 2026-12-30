import { describe, expect, it } from "vitest";
import {
  CALLBACK_PATH,
  CONNECT_PATH,
  isTicket,
  readReturn,
  REFRESH_PATH,
  REVOKE_PATH,
  TOKEN_PATH,
} from "@studium-autopilot/notion";
import { base64url } from "@studium-autopilot/connector";
import { platform } from "../app";
import production from "../worker";
import { isNotionPath, notionRoute, SIGN_IN_MS, type NotionDeps } from "./notionRoutes";

const ORIGIN = "https://mcp.example.org";
const ENV = { NOTION_CLIENT_ID: "client", NOTION_CLIENT_SECRET: "s3cret" };
const PEPPER = new Uint8Array(32).fill(7);
const VERIFIER = "v".repeat(43);
const hashed = async (text: string) =>
  base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))));

/** The routes against a Notion that answers `answer`; `asked` is what went to it, `lines` what was logged. */
function world(
  answer: () => Response = () =>
    Response.json({ access_token: "ntn_a", refresh_token: "nrt_r", workspace_name: "Zuhause", workspace_id: "1f-2" }),
) {
  const asked: { url: string; init: RequestInit }[] = [];
  const lines: unknown[] = [];
  let now = 1_000;
  const deps: NotionDeps = {
    fetch: async (url, init) => (asked.push({ url, init }), answer()),
    now: () => now,
    platform,
    pepper: PEPPER,
    log: (line) => void lines.push(line),
  };
  const get = (path: string, env = ENV) => notionRoute(new Request(`${ORIGIN}${path}`), env, deps);
  const post = (path: string, body: unknown, env = ENV) =>
    notionRoute(new Request(`${ORIGIN}${path}`, { method: "POST", body: JSON.stringify(body) }), env, deps);
  /** Notion's page answered yes: the link the server's page opens the app with. */
  const back = async (query = "code=c0de") => {
    const page = await (await get(`${CALLBACK_PATH}?${query}&state=${await hashed(VERIFIER)}`)).text();
    return readReturn((/class="button" href="([^"]+)"/.exec(page)?.[1] ?? "").replace(/&amp;/g, "&"));
  };
  const ticket = async () => {
    const returned = await back();
    if (!returned?.ticket) throw new Error("no ticket");
    return returned.ticket;
  };
  return { asked, lines, deps, get, post, back, ticket, later: (ms: number) => void (now += ms) };
}

describe("signing in to Notion", () => {
  it("goes on to Notion with the app's challenge as state and our one redirect", async () => {
    const challenge = await hashed(VERIFIER);
    const answer = await world().get(`${CONNECT_PATH}?c=${challenge}`);
    expect(answer.status).toBe(302);
    const to = new URL(answer.headers.get("location") ?? "");
    expect(to.origin + to.pathname).toBe("https://api.notion.com/v1/oauth/authorize");
    expect(Object.fromEntries(to.searchParams)).toEqual({
      client_id: "client",
      redirect_uri: `${ORIGIN}${CALLBACK_PATH}`,
      response_type: "code",
      owner: "user",
      state: challenge,
    });
  });

  it("hands the access to the app that started it, and the code to nobody", async () => {
    const { asked, back, post, lines } = world();
    const returned = await back();
    expect(returned).toMatchObject({ challenge: await hashed(VERIFIER) });
    expect(JSON.stringify(returned)).not.toContain("c0de");
    const answer = await post(TOKEN_PATH, { ticket: (returned as { ticket: string }).ticket, verifier: VERIFIER });
    expect(await answer.json()).toEqual({
      accessToken: "ntn_a",
      refreshToken: "nrt_r",
      workspace: "Zuhause",
      workspaceId: "1f-2",
    });
    expect(asked[0]?.url).toBe("https://api.notion.com/v1/oauth/token");
    expect(asked[0]?.init.headers).toMatchObject({ authorization: `Basic ${btoa("client:s3cret")}` });
    expect(JSON.parse(String(asked[0]?.init.body))).toEqual({
      grant_type: "authorization_code",
      code: "c0de",
      redirect_uri: `${ORIGIN}${CALLBACK_PATH}`,
    });
    for (const secret of ["c0de", "ntn_a", "nrt_r", "Zuhause", "s3cret", VERIFIER])
      expect(JSON.stringify(lines)).not.toContain(secret);
  });

  it("refuses another verifier, a changed ticket and one too late, without asking Notion", async () => {
    const { asked, ticket, post, later } = world();
    const sealed = await ticket();
    expect(isTicket(sealed)).toBe(true);
    expect((await post(TOKEN_PATH, { ticket: sealed, verifier: "w".repeat(43) })).status).toBe(401);
    const changed = `${sealed.slice(0, 30)}${sealed[30] === "A" ? "B" : "A"}${sealed.slice(31)}`;
    expect((await post(TOKEN_PATH, { ticket: changed, verifier: VERIFIER })).status).toBe(401);
    later(SIGN_IN_MS + 1);
    expect((await post(TOKEN_PATH, { ticket: sealed, verifier: VERIFIER })).status).toBe(401);
    expect(asked).toEqual([]);
  });

  it("brings a student who said no back to the app, with the sign-in it answers", async () => {
    const challenge = await hashed(VERIFIER);
    expect(await world().back("error=access_denied")).toEqual({ challenge, ticket: null });
  });

  it("renews and ends an access", async () => {
    const { asked, post } = world();
    expect((await post(REFRESH_PATH, { refreshToken: "nrt_r" })).status).toBe(200);
    expect(JSON.parse(String(asked[0]?.init.body))).toEqual({ grant_type: "refresh_token", refresh_token: "nrt_r" });
    expect((await post(REVOKE_PATH, { accessToken: "ntn_a" })).status).toBe(204);
    expect(asked[1]?.url).toBe("https://api.notion.com/v1/oauth/revoke");
  });

  it.each([
    [400, { code: "invalid_grant" }, 401],
    [401, { code: "invalid_client" }, 503],
    [429, {}, 502],
    [500, {}, 502],
    [200, {}, 502],
  ])("tells an ended access from trouble of ours or Notion's: %i", async (status, body, ours) => {
    const { post } = world(() => Response.json(body, { status }));
    expect((await post(REFRESH_PATH, { refreshToken: "nrt_r" })).status).toBe(ours);
  });

  it("takes a yes that isn't JSON for trouble of Notion's, and logs no word of the caller's", async () => {
    const { deps, lines, post } = world(() => new Response("<html>"));
    expect((await post(REFRESH_PATH, { refreshToken: "nrt_r" })).status).toBe(502);
    const odd = new Request(`${ORIGIN}${TOKEN_PATH}`, { method: "INVENTED-MEMO" });
    expect((await notionRoute(odd, ENV, deps)).status).toBe(405);
    expect(lines).toEqual([
      { notion: REFRESH_PATH, status: 502 },
      { notion: TOKEN_PATH, status: 405 },
    ]);
  });

  it("is off without the client's secrets", async () => {
    const { get, post } = world();
    expect((await get(`${CONNECT_PATH}?c=${VERIFIER}`)).status).toBe(302);
    expect((await get(`${CONNECT_PATH}?c=${VERIFIER}`, {} as typeof ENV)).status).toBe(503);
    expect((await post(REFRESH_PATH, { refreshToken: "r" }, {} as typeof ENV)).status).toBe(503);
  });

  it("is served by the Worker itself, and answers only its own paths and methods", async () => {
    const env = { DB: null as never, PEPPER: base64url(PEPPER), ...ENV };
    const connect = new Request(`${ORIGIN}${CONNECT_PATH}?c=${VERIFIER}`);
    expect((await production.fetch(connect, env)).status).toBe(302);
    expect((await production.fetch(new Request(`${ORIGIN}${TOKEN_PATH}`), env)).status).toBe(405);
    expect(isNotionPath("/v1/notion/other")).toBe(false);
  });
});
