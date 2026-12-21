/**
 * A device's side of the relay's routes for joining and leaving a space (docs/relay.md › Routes), over HTTP the device brings: the
 * app's `native/relayHttp.ts` on iOS, the Windows main process's own. Each step takes what it needs passed in and returns what
 * the server answered as data; keeping S and T in the device's secret store, obeying a pause and the words are the caller's.
 * - S and T are read from the `SpaceSecret` passed in; T goes only into the `Authorization` header, S into no request, and the
 *   join code only into HKDF (`join.ts`), never into a request.
 * - Nothing here logs.
 */
import type { RelayPlatform } from "../platform";
import { decodeUtf8 } from "../text";

/** A request below `/v1/sync/`: the shape `native/relayHttp.ts` sends. */
export interface ClientRequest {
  method: "GET" | "PUT" | "POST" | "DELETE";
  /** `challenge`, `space`, `join`, `join/claim`, `label`, `files`, `devices/<slot>`. */
  path: string;
  headers: Readonly<Record<string, string>>;
  body?: Uint8Array | string;
  timeoutMs: number;
}

export interface ClientAnswer {
  status: number;
  header(name: string): string | null;
  body: Uint8Array;
}

/** The relay's answer; null when there was none (offline, past its time, a redirect, another address). */
export type ClientHttp = (request: ClientRequest) => Promise<ClientAnswer | null>;

export interface ClientDeps {
  http: ClientHttp;
  platform: RelayPlatform;
}

/** A device's credential on the relay. */
export interface RelayCredential {
  space: string;
  slot: string;
  /** T, 32 bytes as base64url. */
  token: string;
}

/** What a member keeps in its secret store: its credential and S. */
export interface SpaceSecret extends RelayCredential {
  /** S, 32 bytes. */
  key: Uint8Array;
}

export const authorizationOf = (credential: RelayCredential): string =>
  `Bearer ${credential.space}.${credential.slot}.${credential.token}`;

/** A setup step's time limit: each is one small request. */
export const SETUP_MS = 20_000;

/**
 * Why a step didn't work, from the answer or before any request:
 * - `offline`: no answer;
 * - `removed`: 401, the server no longer knows this device (removed, or its space deleted or expired);
 * - `paused`: the relay takes no request now (its step 3, a device's day used up);
 * - `new-devices`: no new devices today (503 `relay_full`, the brake's step 1 or the day's creations);
 * - `devices-full`: the space holds its 8 devices;
 * - `joins-today`: the space's 20 codes of the day are used;
 * - `no-join`: no code waits under this one: it ran out, was used, was mistyped, or its space was deleted;
 * - `proof`: the creation gate refused (its switch off, the proof refused, the challenge run out or used);
 * - `code`: the typed text isn't a code;
 * - `gate-unsupported`, `gate-failed`: this device can't give its gate's proof, or what makes it (Apple, for App Attest) didn't
 *   answer or refused;
 * - `broken`: an answer no relay gives, or a join that doesn't open with the code;
 * - `server`: any other answer.
 */
export type SetupFailure =
  | "offline"
  | "removed"
  | "paused"
  | "new-devices"
  | "devices-full"
  | "joins-today"
  | "no-join"
  | "proof"
  | "code"
  | "gate-unsupported"
  | "gate-failed"
  | "broken"
  | "server";

/** A step that didn't work: why, and the answer that said so (null without one), which the caller obeys for its scope. */
export interface SetupFailed {
  kind: "failed";
  reason: SetupFailure;
  answer: ClientAnswer | null;
}

export const failed = (reason: SetupFailure, answer: ClientAnswer | null = null): SetupFailed => ({
  kind: "failed",
  reason,
  answer,
});

/** The answer's JSON object, or null. */
export function bodyOf(platform: RelayPlatform, answer: ClientAnswer): Record<string, unknown> | null {
  const text = decodeUtf8(platform, answer.body);
  if (text === null) return null;
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** A request with the device's credential. */
export const asMember = (
  deps: ClientDeps,
  credential: RelayCredential,
  request: Omit<ClientRequest, "timeoutMs" | "headers"> & { headers?: Record<string, string> },
) =>
  deps.http({
    ...request,
    headers: { ...request.headers, authorization: authorizationOf(credential) },
    timeoutMs: SETUP_MS,
  });

/** A JSON body. */
export const jsonBody = (value: unknown): Pick<ClientRequest, "headers" | "body"> => ({
  headers: { "content-type": "application/json" },
  body: JSON.stringify(value),
});
