/**
 * Notion and our server's sign-in as one stand-in in memory (`packages/notion/src/testing/fakeNotion.ts`): what the web harness
 * shows and the app's tests sync with. Opening the sign-in answers at once, as a student who taps "Zugriff erlauben" would, or as
 * `saNotion` says: `denied`, `off` (our server has no Notion access), `offline`, `blocked` (the workspace takes no new pages),
 * `small` (a plan that takes only small files, as the free one does).
 */
import {
  READY_PATH,
  REFRESH_PATH,
  REVOKE_PATH,
  TOKEN_PATH,
  type NotionRequest,
  type NotionReturn,
} from "@studium-autopilot/notion";
import { createFakeNotion, type FakeNotion } from "@studium-autopilot/notion/testing";
import type { NotionDeps } from "../services/notion/deps";
import type { NotionFetch } from "./notionHttp";

export const WEB_NOTION_STARTS = ["up", "denied", "off", "offline", "blocked", "small"] as const;
export type WebNotionStart = (typeof WEB_NOTION_STARTS)[number];

export interface WebNotion {
  notion: FakeNotion;
  deps: NotionDeps;
  /** The access Notion takes now; another one is refused, as after it ran out. */
  accessToken: string;
  refreshToken: string;
  workspaceId: string;
  /** Every request, as method and address. */
  requests: string[];
  start: WebNotionStart;
}

const ORIGIN = "https://mcp.studium-autopilot.de";
/** The file in a form as `formOf` builds it. */
function fileOf(body: Uint8Array): NonNullable<NotionRequest["file"]> {
  // One character per byte, so places in the text are places in the bytes.
  const head = Array.from(body.subarray(0, 1000), (byte) => String.fromCharCode(byte)).join("");
  const start = head.indexOf("\r\n\r\n", head.indexOf('name="file"')) + 4;
  const part = /name="part_number"\r\n\r\n(\d+)/.exec(head)?.[1];
  const boundary = head.slice(0, head.indexOf("\r\n"));
  return {
    name: /filename="([^"]*)"/.exec(head)?.[1] ?? "",
    type: /content-type: ([^\r]+)/.exec(head)?.[1] ?? "",
    bytes: body.slice(start, body.length - boundary.length - 6),
    ...(part === undefined ? {} : { part: Number(part) }),
  };
}

const TICKET = "stand-in-ticket-".repeat(4);

export function createWebNotion(start: WebNotionStart, comeBack: (back: NotionReturn) => void): WebNotion {
  const notion = createFakeNotion();
  if (start === "blocked") notion.state = "blocked";
  if (start === "small") notion.limit = 2000;
  let renewals = 0;
  const answer = (url: string, status: number, body: unknown = null, retryAfter: number | null = null) => ({
    status,
    url,
    headers: { get: (name: string) => (name === "retry-after" && retryAfter !== null ? String(retryAfter) : null) },
    text: async () => (body === null ? "" : JSON.stringify(body)),
  });
  const access = () => ({
    accessToken: world.accessToken,
    refreshToken: world.refreshToken,
    workspace: "Mein Notion",
    workspaceId: world.workspaceId,
  });
  const fetch: NotionFetch = async (url, init) => {
    world.requests.push(`${init.method} ${url}`);
    if (world.start === "offline") throw new TypeError("Network request failed");
    if (init.redirect !== "error" || init.credentials !== "omit") throw new Error("no cookies, no redirects");
    if (url.startsWith("https://api.notion.com/v1/")) {
      if (init.headers.authorization !== `Bearer ${world.accessToken}`)
        return answer(url, 401, { code: "unauthorized" });
      const request: NotionRequest = {
        method: init.method as "GET" | "POST" | "PATCH",
        path: url.slice("https://api.notion.com/v1/".length),
        ...(init.body === undefined
          ? {}
          : typeof init.body === "string"
            ? { body: JSON.parse(init.body) as unknown }
            : { file: fileOf(init.body) }),
      };
      const said = await notion.http(request, Infinity);
      if (said === null) throw new TypeError("Network request failed");
      return answer(url, said.status, said.body, said.retryAfter);
    }
    if (world.start === "off") return answer(url, 503, { error: "notion_off" });
    const sent = JSON.parse(typeof init.body === "string" ? init.body : "{}") as Record<string, string>;
    switch (url.slice(ORIGIN.length)) {
      case READY_PATH:
        return answer(url, 204);
      case TOKEN_PATH:
        return sent.ticket === TICKET ? answer(url, 200, access()) : answer(url, 401, { error: "refused" });
      case REFRESH_PATH:
        if (sent.refreshToken !== world.refreshToken) return answer(url, 401, { error: "refused" });
        renewals++;
        world.accessToken = `ntn_stand-in-${renewals}`;
        world.refreshToken = `nrt_stand-in-${renewals}`;
        return answer(url, 200, access());
      case REVOKE_PATH:
        world.accessToken = "revoked";
        return answer(url, 204);
      default:
        return answer(url, 404);
    }
  };
  const world: WebNotion = {
    notion,
    accessToken: "ntn_stand-in",
    refreshToken: "nrt_stand-in",
    workspaceId: "stand-in-1",
    requests: [],
    start,
    deps: {
      origin: ORIGIN,
      fetch,
      standIn: true,
      open: async (url) => {
        const challenge = new URL(url).searchParams.get("c") ?? "";
        comeBack(
          world.start === "denied" ? { kind: "denied", challenge } : { kind: "ticket", ticket: TICKET, challenge },
        );
      },
    },
  };
  return world;
}
