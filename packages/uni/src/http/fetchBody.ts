/** Request timeout/abort guards and capped response body streaming for fetchTransport. */
import type { Clock } from "@studium-autopilot/core";
import { isUniError, UniError } from "../errors";
import type { FetchResponseLike } from "./fetchTransport";
import type { AbortSignalLike, TransportRequest } from "./transport";
import { hostOf } from "./url";

interface Platform {
  AbortController: new () => { readonly signal: AbortSignalLike; abort(): void };
  TextDecoder: new () => { decode(bytes: Uint8Array): string };
  setTimeout(run: () => void, ms: number): unknown;
  clearTimeout(timer: unknown): void;
}
export const web = globalThis as unknown as Platform;

/** The part of a response body stream (`ReadableStream<Uint8Array>`) this file reads. */
export function guard(request: TransportRequest, clock: Clock) {
  const controller = new web.AbortController();
  const startedAt = clock.now();
  let timedOut = false;
  let answer: number | null = null;
  let stop: (reason: Error) => void = () => undefined;
  const stopped = new Promise<never>((_, reject) => {
    stop = reject;
  });
  // Raced only while the work runs; a stop after it settled has nobody to tell.
  stopped.catch(() => undefined);
  const onAbort = () => {
    controller.abort();
    stop(new Error("aborted"));
  };
  const expire = () => {
    timedOut = true;
    controller.abort();
    stop(new Error("time limit"));
  };
  const timer = web.setTimeout(expire, request.timeoutMs);
  const answerTimer = request.answerTimeoutMs === undefined ? null : web.setTimeout(expire, request.answerTimeoutMs);
  request.signal?.addEventListener("abort", onAbort);
  if (request.signal?.aborted) onAbort();
  return {
    signal: controller.signal,
    /** `work`, or the stop at the limit or the caller's abort, whichever comes first. */
    within: <T>(work: Promise<T>): Promise<T> => Promise.race([work, stopped]),
    /** The limit passed or the caller aborted: a body still arriving must not be written on. */
    over: () => timedOut || request.signal?.aborted === true,
    answered(status: number) {
      answer = status;
      if (answerTimer !== null) web.clearTimeout(answerTimer);
    },
    done() {
      web.clearTimeout(timer);
      if (answerTimer !== null) web.clearTimeout(answerTimer);
      request.signal?.removeEventListener("abort", onAbort);
    },
    fail(error: unknown, url: string): UniError {
      const host = hostOf(url);
      if (request.signal?.aborted) return new UniError("aborted", { host });
      if (isUniError(error) && !timedOut) return error;
      const limit =
        answer === null ? Math.min(request.timeoutMs, request.answerTimeoutMs ?? request.timeoutMs) : request.timeoutMs;
      if (timedOut || clock.now() - startedAt >= limit)
        return new UniError("timeout", answer === null ? { host } : { host, status: answer });
      return new UniError("network", { host });
    },
  };
}

/**
 * Throws once the run is `over`, cancelling `response`'s body if there is one: the caller has its error already, so an answer
 * that comes after it is dropped before it can store cookies, send the next hop (outside the throttle slot the session gave
 * back) or reopen a download file the caller deleted.
 */
export async function dropLate(
  run: { over(): boolean },
  url: string,
  response: FetchResponseLike | null,
): Promise<void> {
  if (!run.over()) return;
  await response?.body?.cancel().catch(() => undefined);
  throw new UniError("aborted", { host: hostOf(url) });
}

/** How often at most a body's arriving bytes count as an answer of its host (`TransportRequest.onAnswer`). */
export const BODY_ANSWER_MS = 1_000;

/**
 * `sink`, which also reports the body's bytes as answers of `url` while they arrive, at most once every `BODY_ANSWER_MS`: a host
 * sending a large file keeps answering as long as bytes come, and stops when they stop (a connection that stalls when eduVPN drops).
 */
export function reporting(
  request: TransportRequest,
  url: string,
  clock: Clock,
  sink: (chunk: Uint8Array) => Promise<void>,
) {
  let last = clock.now();
  return async (chunk: Uint8Array) => {
    const now = clock.now();
    if (request.onAnswer && now - last >= BODY_ANSWER_MS) {
      last = now;
      request.onAnswer(url);
    }
    await sink(chunk);
  };
}

/** Streams the body to `sink`, stopping as soon as it grows past `maxBytes`. */
export async function readBody(
  response: FetchResponseLike,
  url: string,
  maxBytes: number,
  sink: (chunk: Uint8Array) => Promise<void>,
): Promise<number> {
  const declared = Number(response.headers.get("content-length") ?? "");
  if (Number.isFinite(declared) && declared > maxBytes)
    throw new UniError("too-large", { host: hostOf(url), bytes: declared });
  if (!response.body) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length > maxBytes) throw new UniError("too-large", { host: hostOf(url), bytes: bytes.length });
    await sink(bytes);
    return bytes.length;
  }
  const reader = response.body.getReader();
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    total += value.length;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      throw new UniError("too-large", { host: hostOf(url), bytes: total });
    }
    await sink(value);
  }
  return total;
}

export function concat(chunks: readonly Uint8Array[], length: number): Uint8Array {
  const out = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

/** Throws `blocked-host` when the request names its allowed hosts and `url` isn't an https URL on one of them. */
