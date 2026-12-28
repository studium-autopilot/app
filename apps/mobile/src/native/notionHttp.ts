/**
 * HTTP for the Notion link (AGENTS.md › Promises): the student's data goes only to `https://api.notion.com/v1/`, with their
 * access in the `Authorization` header, and the sign-in only to our server's Notion paths. No cookies, no redirect followed, an
 * answer from another address counts as none, 30 s at most. A request to anything else is never sent.
 */
import { NOTION_VERSION, type NotionHttp } from "@studium-autopilot/notion";
import { untilAborted } from "./abortable";

const API = "https://api.notion.com/v1/";
const TIMEOUT_MS = 30_000;
/** Ids, the routes' words and an encoded query: no `..`, no second address, no fragment. */
const API_PATH = /^[a-z_]+(?:\/[A-Za-z0-9-]+)*(?:\/[a-z]+)?(?:\?[A-Za-z0-9_\-.~%=&!'()*]*)?$/;
const BROKER_PATH = /^\/v1\/notion(?:\/[a-z]+)?$/;

/** What of `fetch` this uses; the global one and expo/fetch both fit. */
export type NotionFetch = (
  url: string,
  init: {
    method: string;
    headers: Readonly<Record<string, string>>;
    body?: string;
    credentials: "omit";
    redirect: "error";
    signal: AbortSignal;
  },
) => Promise<{ status: number; url: string; headers: { get(name: string): string | null }; text(): Promise<string> }>;

type Answer = { status: number; body: unknown; retryAfter: number | null };

async function ask(
  send: NotionFetch,
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string },
  ended?: AbortSignal,
): Promise<Answer | null> {
  const controller = new AbortController();
  const stop = () => controller.abort();
  const timer = setTimeout(stop, TIMEOUT_MS);
  ended?.addEventListener("abort", stop);
  try {
    if (ended?.aborted) return null;
    const response = await send(url, { ...init, credentials: "omit", redirect: "error", signal: controller.signal });
    if (response.url && response.url !== url) return null;
    const text = await untilAborted(response.text(), controller.signal);
    const retry = Number(response.headers.get("retry-after"));
    let body: unknown = null;
    try {
      body = text === "" ? null : JSON.parse(text);
    } catch {
      // Not JSON: the status alone says what it was.
    }
    return { status: response.status, body, retryAfter: Number.isFinite(retry) && retry > 0 ? retry : null };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    ended?.removeEventListener("abort", stop);
  }
}

/** Notion's API with the access `token` reads right before each request; null (it is gone) sends nothing. */
export function notionHttp(send: NotionFetch, token: () => Promise<string | null>, ended?: AbortSignal): NotionHttp {
  return async ({ method, path, body }) => {
    if (!API_PATH.test(path)) return null;
    const access = await token();
    if (access === null) return { status: 401, body: null, retryAfter: null };
    return ask(
      send,
      `${API}${path}`,
      {
        method,
        headers: {
          authorization: `Bearer ${access}`,
          "notion-version": NOTION_VERSION,
          ...(body === undefined ? {} : { "content-type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      },
      ended,
    );
  };
}

/** Our server's part of the sign-in; `body` null asks with GET. */
export type NotionBroker = (path: string, body: Readonly<Record<string, string>> | null) => Promise<Answer | null>;

export function notionBroker(origin: string, send: NotionFetch): NotionBroker {
  return async (path, body) =>
    BROKER_PATH.test(path)
      ? ask(send, `${origin}${path}`, {
          method: body === null ? "GET" : "POST",
          headers: body === null ? {} : { "content-type": "application/json" },
          ...(body === null ? {} : { body: JSON.stringify(body) }),
        })
      : null;
}
