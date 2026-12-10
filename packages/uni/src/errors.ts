/**
 * Errors of the access layer. They carry a kind and at most a host name, an HTTP status and a byte count: never a response
 * body, form value, cookie, query string or password, so they are safe to log and to show in a bug report.
 *
 * This file imports nothing, so the Node live-test transport in `tools/` can load it without a bundler.
 */
export type UniErrorKind =
  /** The URL is not https on an allowed host of the session's service (request, redirect target or final URL). */
  | "blocked-host"
  /**
   * No response within the time limit. `status` is the last answer's status when the server had answered (a redirect, or the
   * head of a body that then came too slowly), null when nothing came back at all.
   */
  | "timeout"
  /** The connection failed. */
  | "network"
  /**
   * An ILIAS or Alma request got no answer at all while the university's website did (`http/timeoutProbe.ts`): the device is
   * outside the university network, which lets ILIAS and Alma in only through eduVPN.
   */
  | "vpn-required"
  /** The body is larger than the caller allowed. */
  | "too-large"
  /** The caller's abort signal fired. */
  | "aborted"
  /** The transport broke its contract (for example no final URL). */
  | "protocol";

export interface UniErrorDetails {
  host?: string;
  status?: number;
  bytes?: number;
}

export class UniError extends Error {
  readonly kind: UniErrorKind;
  readonly host: string;
  readonly status: number | null;
  readonly bytes: number | null;

  constructor(kind: UniErrorKind, details: UniErrorDetails = {}) {
    super(details.host ? `${kind} (${details.host})` : kind);
    this.name = "UniError";
    this.kind = kind;
    this.host = details.host ?? "";
    this.status = details.status ?? null;
    this.bytes = details.bytes ?? null;
  }
}

export function isUniError(value: unknown): value is UniError {
  return value instanceof UniError;
}

/** Why a request got no answer: the device is offline, or ILIAS and Alma need eduVPN here (`vpn-required`). */
export type NoAnswer = "offline" | "vpn-required";

/** The `NoAnswer` behind an error, null for every other kind (a refused host, a body too large, an abort). */
export function noAnswerOf(error: UniError): NoAnswer | null {
  if (error.kind === "vpn-required") return "vpn-required";
  return error.kind === "network" || error.kind === "timeout" ? "offline" : null;
}
