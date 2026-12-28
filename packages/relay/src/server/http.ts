/**
 * The HTTP exchange as the relay sees it: plain data, so the server runs in the Worker, in the fake and in tests alike. The
 * platform's streams pass through untouched (`body`): the relay never reads a PUT's bytes, it hands them to the bucket.
 */
export interface RelayRequest {
  method: string;
  /** The path, e.g. `/v1/sync/files`; no query is read. */
  path: string;
  /** Case-insensitive. */
  header(name: string): string | null;
  /** A JSON body, read up to `LIMITS.bodyBytes` (empty for GET, DELETE and PUT). */
  text: string;
  /** A PUT's body, unread; null when there is none. */
  body: unknown;
}

export interface RelayResponse {
  status: number;
  headers: Readonly<Record<string, string>>;
  /** Text, nothing, or a stored object's body as the platform streams it. */
  body: string | null | { stream: unknown; length: number };
  /** The platform's own 101 answer with its socket (the live channel), passed on as it is. */
  upgraded?: unknown;
}

const NO_STORE = { "cache-control": "no-store" } as const;

export function json(status: number, body: unknown, headers: Readonly<Record<string, string>> = {}): RelayResponse {
  return {
    status,
    headers: { "content-type": "application/json", ...NO_STORE, ...headers },
    body: JSON.stringify(body),
  };
}

export const empty = (status: number, headers: Readonly<Record<string, string>> = {}): RelayResponse => ({
  status,
  headers: { ...NO_STORE, ...headers },
  body: null,
});

/** An error the app maps to what it shows; `extra` adds numbers (never ids or names). */
export const refusal = (
  status: number,
  error: string,
  extra: Record<string, unknown> = {},
  headers: Readonly<Record<string, string>> = {},
): RelayResponse => json(status, { error, ...extra }, headers);

/** A JSON object body, or null for anything else. */
export function objectBody(request: RelayRequest): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(request.text);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** A strong ETag of a number, and whether `If-None-Match` names it. */
export const etagOf = (value: number): string => `"${value}"`;
export const matches = (request: RelayRequest, value: number): boolean =>
  (request.header("if-none-match") ?? "").split(",").some((tag) => tag.trim().replace(/^W\//, "") === etagOf(value));
