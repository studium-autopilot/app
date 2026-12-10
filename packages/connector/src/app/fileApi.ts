/**
 * The file requests' routes (docs/connector.md › Files), for the link the credential named: `PUT /v1/files/device` registers how
 * the app is woken (APNs, FCM, or not at all on Windows) with its push address sealed under K, `DELETE` ends it; `GET /v1/files`
 * lists the requests waiting; `PUT /v1/files/<id>` stores a file the app sealed for one, its body handed on unread as the text
 * pack's is (`textApi.ts`); `POST /v1/files/<id>/unavailable` says why it can't. An upload is claimed first by one statement that
 * checks everyone's day and storage, then streamed into R2, then marked stored; one that fails or whose request went meanwhile
 * deletes its object again, and a failed one answers the request `failed`, so another try takes a call's wake. The server checks
 * lengths only; whether a file opens is up to the tool, under K. Where the Worker keeps no files (no R2 binding), every route
 * answers 503 `files_off`.
 */
import { base64url, fromBase64url } from "../bytes";
import { FILES_HEADER } from "../client/contract";
import type { ServerDeps } from "../deps";
import { MAX_SEALED_FILE_BYTES, MIN_SEALED_FILE_BYTES } from "../file/fileBlob";
import { DEVICE_EVERY_MS, MAX_STORED, UPLOADS_PER_DAY } from "../file/fileRules";
import { FILE_KINDS, FILE_UNAVAILABLE, type FileKind, type FileStore, type FileUnavailable } from "../file/fileStore";
import { MAX_SEALED_PUSH_BYTES } from "../file/pushTarget";
import { SEALED_JSON_OVERHEAD } from "../file/sealedJson";
import { emptyResponse, jsonResponse, type HttpRequest, type HttpResponse } from "../http";
import { isId, randomId } from "../keys";
import type { LinkRecord } from "../store";

const DAY_MS = 86_400_000;
const PATH = /^\/v1\/files(?:\/([^/]+)(\/unavailable)?)?$/;

const fail = (status: number, error: string, extra: Record<string, unknown> = {}, headers: Record<string, string> = {}) =>
  jsonResponse(status, { error, ...extra }, headers);
const retryIn = (status: number, error: string, seconds: number) => fail(status, error, { retry_after: seconds }, { "retry-after": `${seconds}` });
const unavailable = () => retryIn(503, "temporarily_unavailable", 60);

function readJson(request: HttpRequest): Record<string, unknown> | null {
  try {
    const body: unknown = JSON.parse(request.body);
    return typeof body === "object" && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** A route of this file's, by method and path. */
export function isFileRoute(method: string, path: string): boolean {
  const match = PATH.exec(path);
  if (!match) return false;
  const [, id, unavailableReason] = match;
  if (id === undefined) return method === "GET";
  if (id === "device") return unavailableReason === undefined && (method === "PUT" || method === "DELETE");
  return unavailableReason === undefined ? method === "PUT" : method === "POST";
}

/**
 * The link follows what the app installed now says, as for decks (`linkApi.ts`): a registered link whose app calls without
 * `FILES_HEADER` takes no requests any more; written only then, and only the registration this call read (an updated app's
 * registration at the same moment stays).
 */
export async function followFiles(deps: ServerDeps, request: HttpRequest, link: LinkRecord): Promise<LinkRecord> {
  const kind = link.fileKind ?? null;
  if (!deps.store.files || kind === null || request.header(FILES_HEADER) === "1") return link;
  await deps.store.files.unregister(link.id, { kind, push: link.filePush ?? null });
  return { ...link, fileKind: null, filePush: null };
}

/** The device's registration: its kind, and for APNs and FCM its address sealed under K (`sealPushTarget`), or none yet. */
async function register(deps: ServerDeps, files: FileStore, request: HttpRequest, link: LinkRecord): Promise<HttpResponse> {
  if (request.header(FILES_HEADER) !== "1") return fail(400, "files_header_required");
  const body = readJson(request);
  const kind = body?.kind;
  if (typeof kind !== "string" || !(FILE_KINDS as readonly string[]).includes(kind)) return fail(400, "invalid_request");
  let push: Uint8Array | null = null;
  if (body?.push !== undefined && body.push !== null) {
    push = typeof body.push === "string" && kind !== "desktop" ? fromBase64url(body.push) : null;
    if (push === null || push.length <= SEALED_JSON_OVERHEAD || push.length > MAX_SEALED_PUSH_BYTES) return fail(400, "invalid_request");
  }
  const now = deps.clock.now();
  const set = await files.register(link.id, { kind: kind as FileKind, push }, now, DEVICE_EVERY_MS);
  if (set === "gone") return fail(404, "not_found");
  if (set === "limited") return retryIn(429, "rate_limited", Math.max(1, Math.ceil(((link.fileAt ?? now) + DEVICE_EVERY_MS - now) / 1000)));
  return emptyResponse(204);
}

async function list(deps: ServerDeps, files: FileStore, link: LinkRecord): Promise<HttpResponse> {
  const waiting = await files.waiting(link.id, deps.clock.now());
  return jsonResponse(200, { requests: waiting.map((entry) => ({ id: entry.id, request: base64url(entry.sealed), expires: entry.expiresAt })) });
}

/** The declared length of a body the Worker didn't hand on, for the right refusal: none 411, too large 413, else 400. */
function refusal(request: HttpRequest): HttpResponse {
  const declared = request.header("content-length");
  if (declared === null || !/^\d{1,12}$/.test(declared.trim())) return fail(411, "length_required");
  return Number(declared) > MAX_SEALED_FILE_BYTES ? fail(413, "too_large") : fail(400, "invalid_request");
}

async function upload(deps: ServerDeps, files: FileStore, request: HttpRequest, id: string, link: LinkRecord): Promise<HttpResponse> {
  const body = request.passed;
  if (body === undefined) return refusal(request);
  if (body.length > MAX_SEALED_FILE_BYTES) return fail(413, "too_large");
  if (body.length < MIN_SEALED_FILE_BYTES) return fail(400, "invalid_request");
  const now = deps.clock.now();
  const mark = randomId(deps.platform);
  // Each claim on the clock as it runs: an eviction between two may have taken the day past midnight.
  const claim = (at: number) => files.claim(id, link.id, { bytes: body.length, mark, now: at }, { day: Math.floor(at / DAY_MS), perDay: UPLOADS_PER_DAY, maxStored: MAX_STORED });
  // A copy R2 didn't delete goes at the next hourly sweep; the alert says R2 failed meanwhile.
  const release = async () => {
    if (!(await files.release(id, link.id, mark, deps.clock.now()))) deps.alert?.({ alert: "failed", endpoint: "/v1/files" });
  };
  let claimed = await claim(now);
  // Everyone's copies are at their cap: the oldest go to make room, once.
  if (claimed === "full" && (await files.evict(body.length))) claimed = await claim(deps.clock.now());
  if (claimed === "gone") return fail(404, "not_found");
  if (claimed === "spent") return retryIn(503, "uploads_today", Math.max(1, Math.ceil((DAY_MS - (deps.clock.now() % DAY_MS)) / 1000)));
  if (claimed === "full") return retryIn(503, "files_full", 60);
  if (!(await files.put(id, mark, body))) {
    await release();
    return unavailable();
  }
  // Its request went while it streamed (the link deleted, the copy's hour over): the object goes again, so none outlives its row.
  if (!(await files.stored(id, link.id, mark, deps.clock.now()))) {
    await release();
    return fail(404, "not_found");
  }
  return jsonResponse(200, { at: now });
}

async function decline(deps: ServerDeps, files: FileStore, request: HttpRequest, id: string, link: LinkRecord): Promise<HttpResponse> {
  const reason = readJson(request)?.reason;
  if (typeof reason !== "string" || !(FILE_UNAVAILABLE as readonly string[]).includes(reason)) return fail(400, "invalid_request");
  return (await files.decline(id, link.id, reason as FileUnavailable, deps.clock.now())) ? emptyResponse(204) : fail(404, "not_found");
}

/** The routes `isFileRoute` names, for the link the credential named. */
export async function fileRoute(deps: ServerDeps, request: HttpRequest, path: string, link: LinkRecord): Promise<HttpResponse> {
  const files = deps.store.files;
  if (!files) return fail(503, "files_off");
  const [, id, reason] = PATH.exec(path) ?? [];
  if (id === undefined) return list(deps, files, link);
  if (id === "device") {
    if (request.method === "PUT") return register(deps, files, request, link);
    await files.unregister(link.id);
    return emptyResponse(204);
  }
  if (!isId(id)) return fail(404, "not_found");
  return reason === undefined ? upload(deps, files, request, id, link) : decline(deps, files, request, id, link);
}

/** Before `DELETE /v1/link` deletes the rows: the link's requests and copies. False: a copy couldn't be deleted. */
export async function removeFilesOf(deps: ServerDeps, linkId: string): Promise<boolean> {
  return deps.store.files ? deps.store.files.removeOf(linkId) : true;
}
