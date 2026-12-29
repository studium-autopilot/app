/**
 * Notion's REST API as far as the sync needs it, over HTTP the app brings. One request at a time: Notion allows 180 a minute on
 * the free plan, and a sync that runs in order can stop anywhere and go on next time. A 429 or 529 waits as long as Notion says
 * and asks again; anything else that isn't an answer ends the sync with its reason (`NotionStop`).
 */

/** The version every request names; its breaking changes are Notion's upgrade guide of the same name. */
export const NOTION_VERSION = "2026-12-01";

export type NotionMethod = "GET" | "POST" | "PATCH";

export interface NotionRequest {
  method: NotionMethod;
  /** Below `https://api.notion.com/v1/`, with its query. */
  path: string;
  body?: unknown;
  /** Sent as a form instead of a body: a file's content, or one part of it, counted from 1. */
  file?: { name: string; type: string; bytes: Uint8Array; part?: number };
}

/** Notion's answer within `ms`; null when there was none (offline, a timeout). `retryAfter` in seconds. */
export type NotionHttp = (
  request: NotionRequest,
  ms: number,
) => Promise<{ status: number; body: unknown; retryAfter: number | null } | null>;

/**
 * Why a sync stopped. `login`: Notion no longer takes the access, the student connects again. `gone`: what was asked for isn't there.
 * `blocked`: the workspace takes nothing new (its plan's limit) or forbids it. `later`: the time was up or Notion
 * is busy; the next sync goes on.
 */
export type NotionProblem = "unreachable" | "login" | "gone" | "blocked" | "refused";
export type StopReason = NotionProblem | "later";

export class NotionStop extends Error {
  constructor(
    readonly reason: StopReason,
    /** Notion's own error code, for the log; never a text of the student's. */
    readonly code: string | null = null,
  ) {
    super(`notion: ${reason}${code ? ` (${code})` : ""}`);
  }
}

export interface NotionClientDeps {
  http: NotionHttp;
  /** Returns early when the sync was ended meanwhile. */
  sleep(ms: number): Promise<void>;
  now(): number;
  /** The sync ends by then (ms on `now`'s clock), a request under way too; read again each time, as it may move closer. */
  readonly deadline: number;
  /** Throws when the sync was ended from outside (switched off, signed out). */
  live(): void;
}

export type Json = Record<string, unknown>;

export interface NotionClient {
  /** The answer's object, or null for a 404. */
  find(path: string): Promise<Json | null>;
  send(method: "POST" | "PATCH", path: string, body: Json): Promise<Json>;
  /** Hands Notion a file; the id to attach it by, within the hour. */
  upload(file: { name: string; type: string; bytes: Uint8Array }): Promise<string>;
}

const MAX_TRIES = 5;
/** A request's own time limit may fire this much before the clock says so. */
const TIMER_SLACK_MS = 50;
/** Notion takes a file up to here in one piece, and a larger one in parts of 5 to 20 MB. */
const ONE_PIECE = 20 * 1024 * 1024;
const PART = 10 * 1024 * 1024;

export const isJson = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const codeOf = (body: unknown): string | null => (isJson(body) && typeof body.code === "string" ? body.code : null);

function reasonOf(status: number): StopReason {
  if (status === 401) return "login";
  if (status === 403 || status === 406) return "blocked";
  if (status === 404) return "gone";
  if (status === 409 || status >= 500) return "later";
  return "refused";
}

export function notionClient(deps: NotionClientDeps): NotionClient {
  async function ask(request: NotionRequest): Promise<{ status: number; body: unknown }> {
    for (let tries = 1; ; tries++) {
      deps.live();
      const left = deps.deadline - deps.now();
      if (left <= 0) throw new NotionStop("later");
      const answer = await deps.http(request, left);
      deps.live();
      if (answer === null) throw new NotionStop(deps.now() + TIMER_SLACK_MS >= deps.deadline ? "later" : "unreachable");
      if (answer.status !== 429 && answer.status !== 529) return answer;
      const wait = Math.max(1, answer.retryAfter ?? 2 ** tries) * 1000;
      if (tries >= MAX_TRIES || deps.now() + wait >= deps.deadline) throw new NotionStop("later", codeOf(answer.body));
      await deps.sleep(wait);
    }
  }
  const objectOf = ({ status, body }: { status: number; body: unknown }): Json => {
    if (status < 200 || status >= 300) throw new NotionStop(reasonOf(status), codeOf(body));
    if (!isJson(body)) throw new NotionStop("refused", "unreadable");
    return body;
  };
  // A create that got no answer may still have made its page: the next sync finds it by its id in the row, never makes a second.
  const send: NotionClient["send"] = async (method, path, body) => objectOf(await ask({ method, path, body }));
  return {
    async find(path) {
      const answer = await ask({ method: "GET", path });
      return answer.status === 404 ? null : objectOf(answer);
    },
    send,
    async upload(file) {
      const { name, type, bytes } = file;
      const parts = bytes.length > ONE_PIECE ? Math.ceil(bytes.length / PART) : null;
      const { id } = await send("POST", "file_uploads", {
        ...(parts === null ? { mode: "single_part" } : { mode: "multi_part", number_of_parts: parts }),
        filename: name,
        content_type: type,
      });
      if (typeof id !== "string") throw new NotionStop("refused", "no_id");
      const give = async (piece: NonNullable<NotionRequest["file"]>) =>
        objectOf(await ask({ method: "POST", path: `file_uploads/${id}/send`, file: piece }));
      if (parts === null) await give(file);
      else {
        for (let part = 1; part <= parts; part++)
          await give({ name, type, bytes: bytes.subarray((part - 1) * PART, part * PART), part });
        await send("POST", `file_uploads/${id}/complete`, {});
      }
      return id;
    },
  };
}
