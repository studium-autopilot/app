/**
 * HTTP for the Notion link (AGENTS.md › Promises): the student's data goes only to `https://api.notion.com/v1/`, with their
 * access in the `Authorization` header, and the sign-in only to our server's Notion paths. No cookies, no redirect followed, an
 * answer from another address counts as none, 30 s at most. A request to anything else is never sent.
 */
import { NOTION_VERSION, type NotionHttp, type NotionRequest } from "@studium-autopilot/notion";
import { untilAborted } from "./abortable";

const API = "https://api.notion.com/v1/";
const TIMEOUT_MS = 30_000;
/** A file or a part of one, 20 MB at most, on a slow uplink. */
const UPLOAD_MS = 180_000;
/** Ids, the routes' words and an encoded query: no `..`, no second address, no fragment. */
const API_PATH = /^[a-z_]+(?:\/[A-Za-z0-9-]+)*(?:\/[a-z]+)?(?:\?[A-Za-z0-9_\-.~%=&!'()*]*)?$/;
const BROKER_PATH = /^\/v1\/notion(?:\/[a-z]+)?$/;

/** What of `fetch` this uses; the global one and expo/fetch both fit. */
export type NotionFetch = (
  url: string,
  init: {
    method: string;
    headers: Readonly<Record<string, string>>;
    body?: string | Uint8Array<ArrayBuffer>;
    credentials: "omit";
    redirect: "error";
    signal: AbortSignal;
  },
) => Promise<{ status: number; url: string; headers: { get(name: string): string | null }; text(): Promise<string> }>;

/** What the Notion link needs from the platform (`AppStoreDeps.notion`). Absent: this build has none and says where it is. */
export interface NotionDeps {
  /** Our server, which adds the client secret to the sign-in (`https://mcp.studium-autopilot.de`). */
  origin: string;
  fetch: NotionFetch;
  /** Opens the sign-in in the browser, where the student may be signed in to Notion already. */
  open(url: string): Promise<void>;
  /** The stand-in Notion of the harness and the tests: demo mode may use it, never the student's real one. */
  standIn?: boolean;
}

type Answer = { status: number; body: unknown; retryAfter: number | null };
type Init = { method: string; headers: Record<string, string>; body?: string | Uint8Array<ArrayBuffer> };

/** `prepare` counts towards the time too, as it may wait for the Keychain; null from it is an access that is gone. */
async function ask(
  send: NotionFetch,
  url: string,
  prepare: () => Promise<Init | null>,
  timeout = TIMEOUT_MS,
  ends: readonly AbortSignal[] = [],
): Promise<Answer | null> {
  const controller = new AbortController();
  const stop = () => controller.abort();
  const timer = setTimeout(stop, timeout);
  for (const end of ends) end.addEventListener("abort", stop);
  let prepared = false;
  try {
    if (ends.some((end) => end.aborted)) return null;
    const init = await untilAborted(prepare(), controller.signal);
    prepared = true;
    if (init === null) return { status: 401, body: null, retryAfter: null };
    const request = send(url, { ...init, credentials: "omit", redirect: "error", signal: controller.signal });
    const response = await untilAborted(request, controller.signal);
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
  } catch (error) {
    // A Keychain that can't be read is the app's trouble, not a Notion that can't be reached.
    if (!prepared && !controller.signal.aborted) throw error;
    return null;
  } finally {
    clearTimeout(timer);
    for (const end of ends) end.removeEventListener("abort", stop);
  }
}

const nonce = () => Math.random().toString(36).slice(2).padEnd(12, "0");

/** One file as a form, built by hand: the platforms' `FormData` take a file's bytes each in their own way. */
export function formOf(file: NonNullable<NotionRequest["file"]>): { type: string; body: Uint8Array<ArrayBuffer> } {
  const text = new TextEncoder();
  // New each time: a file that holds the last one, as a saved request does, would end there.
  const boundary = `studium-autopilot-${nonce()}${nonce()}`;
  const name = file.name.replace(/["\\\r\n]/g, "_");
  const part =
    file.part === undefined
      ? ""
      : `--${boundary}\r\ncontent-disposition: form-data; name="part_number"\r\n\r\n${file.part}\r\n`;
  const head = text.encode(
    `${part}--${boundary}\r\ncontent-disposition: form-data; name="file"; filename="${name}"\r\ncontent-type: ${file.type}\r\n\r\n`,
  );
  const tail = text.encode(`\r\n--${boundary}--\r\n`);
  const body = new Uint8Array(head.length + file.bytes.length + tail.length);
  body.set(head);
  body.set(file.bytes, head.length);
  body.set(tail, head.length + file.bytes.length);
  return { type: `multipart/form-data; boundary=${boundary}`, body };
}

/**
 * Notion's API with the access `token` reads right before each request; null (it is gone) sends nothing. A request ends with the
 * time it is given, and when one of `ends` fires.
 */
export function notionHttp(
  send: NotionFetch,
  token: () => Promise<string | null>,
  ends: readonly AbortSignal[] = [],
): NotionHttp {
  return async ({ method, path, body, file }, ms) => {
    if (!API_PATH.test(path)) return null;
    const prepare = async () => {
      const access = await token();
      if (access === null) return null;
      const form = file && formOf(file);
      return {
        method,
        headers: {
          authorization: `Bearer ${access}`,
          "notion-version": NOTION_VERSION,
          ...(form ? { "content-type": form.type } : body === undefined ? {} : { "content-type": "application/json" }),
        },
        ...(form ? { body: form.body } : body === undefined ? {} : { body: JSON.stringify(body) }),
      };
    };
    return ask(send, `${API}${path}`, prepare, Math.min(file ? UPLOAD_MS : TIMEOUT_MS, ms), ends);
  };
}

/** Our server's part of the sign-in; `body` null asks with GET. */
export type NotionBroker = (path: string, body: Readonly<Record<string, string>> | null) => Promise<Answer | null>;

export function notionBroker(origin: string, send: NotionFetch): NotionBroker {
  return async (path, body) =>
    BROKER_PATH.test(path)
      ? ask(send, `${origin}${path}`, async (): Promise<Init> => ({
          method: body === null ? "GET" : "POST",
          headers: { ...(body === null ? {} : { "content-type": "application/json" }) },
          ...(body === null ? {} : { body: JSON.stringify(body) }),
        }))
      : null;
}
