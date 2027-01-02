/**
 * Declarative Valibot schemas for what the renderer sends over IPC, before any handler logic runs: uni requests have exact
 * fields with sane bounds and stripped renderer headers, downloads target `tmp/` (never `tmp/postfach/`), file paths stay
 * syntactically inside the app's folders (`isAppPath`), secret keys refuse `relay.*`, and enums derive from the shared bridge
 * constants. Every schema carries a fixed message so rejected payloads never echo untrusted values (secrets, paths, URLs) into
 * error messages.
 */
import * as v from "valibot";
import { utf8Length } from "@studium-autopilot/core";
import { LABEL_BYTES, MAX_TEXT_BYTES } from "@studium-autopilot/relay";
import { LIMITS } from "@studium-autopilot/uni";
import {
  DESKTOP_APPEARANCES,
  DESKTOP_DB_NAMES,
  DESKTOP_ZOOM_REQUESTS,
  MAIN_PROCESS_SECRET,
  type WireDownload,
  type WireRequest,
} from "@studium-autopilot/bridge";
import { MAX_RELAY_REQUEST_MS } from "@studium-autopilot/bridge/relay";
import { RELAY_CONSENT_VERSION } from "@studium-autopilot/bridge/relay";
import { CONNECTOR_HEADERS, MAX_CONNECTOR_BYTES, isConnectorPath } from "./connectorHttp";
import { belowRoot, isAppPath, rootOf } from "./files/confine";
import type { SqlValue } from "./store/database";
import { MAX_SECRET_VALUE, MAIN_SECRET_ERROR, SECRET_KEY_PATTERN } from "./store/secrets";

/** A request's form body: the university's forms are a few KB; nothing near this is one. */
export const MAX_BODY_CHARS = 4 * 1024 * 1024;
/**
 * Bytes in one call: a chunk of a picked file (4 MB), an attachment written whole (30 MB at most) or a mail with its attachments
 * in base64 (25 MB before encoding). One message never holds more than this in the main process's memory.
 */
export const MAX_BYTES = 64 * 1024 * 1024;
/** SQL statement text cap (1 MiB). */
export const MAX_SQL_CHARS = 1024 * 1024;
/** Maximum length of a `file://` URI crossing the bridge. */
export const MAX_URI_CHARS = 8192;

const MAX_SQL_PARAMS = 100_000;
const MAX_STRING_LIST = 10_000;
// Match `packages/relay/src/parts.ts` (`MAX_ID_LENGTH`, `MAX_NAME_LENGTH`).
const MAX_RELAY_ID = 64;
const MAX_RELAY_NAME = 128;

const MAIL_SERVERS = ["imap", "smtp"] as const;
const HTTP_METHODS = ["GET", "POST"] as const;
const REDIRECT_MODES = ["follow", "manual"] as const;

const boundedString = (what: string, max: number) => v.pipe(v.string(`bad ${what}`), v.maxLength(max, `bad ${what}`));

const positiveClamped = (max: number, what: string) =>
  v.pipe(
    v.number(`bad ${what}`),
    v.finite(`bad ${what}`),
    v.gtValue(0, `bad ${what}`),
    v.transform((value) => Math.min(value, max)),
  );

export const positiveIdSchema = v.pipe(v.number("bad id"), v.safeInteger("bad id"), v.minValue(1, "bad id"));

export const positiveTimeoutSchema = v.pipe(
  v.number("bad timeout"),
  v.finite("bad timeout"),
  v.gtValue(0, "bad timeout"),
);

export const bytesSchema = v.pipe(
  v.instance(Uint8Array, "bad bytes"),
  v.check((bytes) => bytes.byteLength <= MAX_BYTES, "bad bytes"),
);

export const hostsSchema = v.pipe(
  v.array(boundedString("hosts", 1024), "bad hosts"),
  v.maxLength(MAX_STRING_LIST, "bad hosts"),
);

export const centralUrlSchema = boundedString("url", 1024);

/** A request's JSON: the receiver takes at most 4 KB. */
export const suggestionSchema = boundedString("suggestion", 4096);

/** A call to the AI connector: a path of its own, the headers its client sets and no other, and at most the largest pack. */
export const connectorRequestSchema = v.strictObject(
  {
    method: v.picklist(["GET", "POST", "PUT", "DELETE"], "bad method"),
    path: v.pipe(boundedString("path", 200), v.check(isConnectorPath, "bad path")),
    headers: v.record(v.picklist(CONNECTOR_HEADERS, "bad headers"), boundedString("headers", 1024), "bad headers"),
    body: v.exactOptional(
      v.union(
        [
          boundedString("body", MAX_CONNECTOR_BYTES),
          v.pipe(
            v.instance(Uint8Array, "bad body"),
            v.check((bytes) => bytes.byteLength <= MAX_CONNECTOR_BYTES, "bad body"),
          ),
        ],
        "bad body",
      ),
    ),
  },
  "bad request",
);

/** A request to the student's own server: `ownServer.ts` checks its address; here only what a request of the app's can be. */
export const mirrorRequestSchema = v.strictObject(
  {
    method: v.picklist(["HEAD", "GET", "PUT", "DELETE", "MKCOL"], "bad method"),
    url: boundedString("url", 4096),
    headers: v.record(
      v.picklist(["authorization", "content-type"], "bad headers"),
      boundedString("headers", 4096),
      "bad headers",
    ),
    body: v.exactOptional(v.union([boundedString("body", MAX_BYTES), bytesSchema], "bad body")),
  },
  "bad request",
);
export const mirrorAddressSchema = boundedString("address", 2048);

export const appPathSchema = v.pipe(v.string("bad path"), v.check(isAppPath, "bad path"));

export const fileUriSchema = v.pipe(
  v.string("bad uri"),
  v.maxLength(MAX_URI_CHARS, "bad uri"),
  v.startsWith("file://", "bad uri"),
);

export const fileUriListSchema = v.pipe(v.array(fileUriSchema, "bad uris"), v.maxLength(MAX_STRING_LIST, "bad uris"));

export const dbNameSchema = v.picklist(DESKTOP_DB_NAMES, "bad database");

export const sqlSchema = boundedString("sql", MAX_SQL_CHARS);

const sqlValueSchema: v.GenericSchema<SqlValue> = v.union(
  [
    v.null("bad sql params"),
    boundedString("sql params", MAX_BYTES),
    v.pipe(v.number("bad sql params"), v.finite("bad sql params")),
    bytesSchema,
  ],
  "bad sql params",
);

export const sqlParamsSchema = v.pipe(
  v.array(sqlValueSchema, "bad sql params"),
  v.maxLength(MAX_SQL_PARAMS, "bad sql params"),
);

/** Renderer secret keys: valid syntax and never `relay.*` (S and T stay in the main process, AGENTS.md › Promises). */
export const rendererSecretKeySchema = v.pipe(
  v.string("bad secret key"),
  v.regex(SECRET_KEY_PATTERN, "bad secret key"),
  v.check((key) => !MAIN_PROCESS_SECRET.test(key), MAIN_SECRET_ERROR),
);

export const secretValueSchema = boundedString("secret", MAX_SECRET_VALUE);

export const mailServerSchema = v.picklist(MAIL_SERVERS, "bad mail server");

export const appearanceSchema = v.picklist(DESKTOP_APPEARANCES, "bad appearance");

export const zoomRequestSchema = v.picklist(DESKTOP_ZOOM_REQUESTS, "bad zoom");

/** More than the plan ever holds (`IOS_PENDING_LIMIT` in the app's `notificationPlan.ts`, 64). */
const MAX_REMINDERS = 200;
/** Windows shows a few lines; a longer text is cut, so one long title of the student's own never costs the whole plan. */
const shownText = (max: number) =>
  v.pipe(
    boundedString("notification", MAX_SQL_CHARS),
    v.transform((text) => text.slice(0, max)),
  );

const notificationEntries = {
  title: shownText(200),
  body: shownText(1000),
  /** A path of the app's own pages: one slash first, then no address, query or backslash. */
  route: v.pipe(boundedString("route", 4096), v.regex(/^\/(?![/\\])[^\s?#\\]*$/, "bad route")),
};

export const notificationSchema = v.strictObject(notificationEntries, "bad notification");

export const reminderListSchema = v.pipe(
  v.array(
    v.strictObject(
      {
        ...notificationEntries,
        id: boundedString("id", 4096),
        at: v.pipe(v.number("bad time"), v.safeInteger("bad time")),
      },
      "bad reminder",
    ),
    "bad reminders",
  ),
  v.maxLength(MAX_REMINDERS, "bad reminders"),
);

const allowedHostsInputSchema = v.custom<readonly string[]>(
  (value) =>
    Array.isArray(value) &&
    value.length <= 100 &&
    value.every((item) => typeof item === "string" && item.length <= 1024),
  "bad allowedHosts",
);

const wireHeadersSchema = v.pipe(
  v.record(boundedString("headers", 256), boundedString("headers", 4096), "bad headers"),
  v.check((headers) => Object.keys(headers).length <= 100, "bad headers"),
);

const wireRequestEntries = {
  url: boundedString("url", 16 * 1024),
  method: v.picklist(HTTP_METHODS, "bad method"),
  // Accepted for shape compatibility with `TransportRequest`, then discarded: the main process sets its own headers.
  headers: v.optional(wireHeadersSchema),
  body: v.nullable(boundedString("body", MAX_BODY_CHARS)),
  redirect: v.picklist(REDIRECT_MODES, "bad redirect"),
  timeoutMs: positiveClamped(LIMITS.fileTimeoutMs, "timeout"),
  answerTimeoutMs: v.optional(positiveClamped(LIMITS.fileTimeoutMs, "answer timeout")),
  maxBytes: positiveClamped(2 * 1024 * 1024 * 1024, "size limit"),
  allowedHosts: v.optional(allowedHostsInputSchema),
  anonymous: v.optional(v.boolean("bad anonymous")),
};

function normalizeWireRequest(request: {
  url: string;
  method: WireRequest["method"];
  body: string | null;
  redirect: WireRequest["redirect"];
  timeoutMs: number;
  answerTimeoutMs?: number | undefined;
  maxBytes: number;
  anonymous?: boolean | undefined;
}): WireRequest {
  return {
    url: request.url,
    method: request.method,
    // The main process's sessions set their own headers; the renderer's are not sent.
    headers: {},
    body: request.body,
    redirect: request.redirect,
    timeoutMs: request.timeoutMs,
    ...(request.answerTimeoutMs === undefined ? {} : { answerTimeoutMs: request.answerTimeoutMs }),
    maxBytes: request.maxBytes,
    ...(request.anonymous === true ? { anonymous: true } : {}),
  };
}

export const wireRequestSchema = v.pipe(
  v.strictObject(wireRequestEntries, "bad request"),
  v.check((request) => request.body === null || request.method === "POST", "bad body"),
  v.transform(normalizeWireRequest),
);

/** Confined strictly below `tmp/` (rejects `tmp` itself and `tmp/postfach/` in any letter case, which belongs to mail attachments). */
const downloadDestinationSchema = v.pipe(
  v.string("bad destination"),
  v.check((path) => isAppPath(path) && rootOf(path) === "tmp" && belowRoot(path), "bad destination"),
);

export const wireDownloadSchema = v.pipe(
  v.strictObject({ ...wireRequestEntries, destination: downloadDestinationSchema }, "bad download"),
  v.check((request) => request.method === "GET" && request.body === null, "bad download"),
  v.transform((request): WireDownload => ({ ...normalizeWireRequest(request), destination: request.destination })),
);

/** The relay's listing number the renderer holds, or null for a full listing. */
export const sinceSchema = v.nullable(
  v.pipe(v.number("bad since"), v.safeInteger("bad since"), v.minValue(0, "bad since")),
);

export const relayDeviceSchema = boundedString("device", MAX_RELAY_ID);
export const relayNameSchema = boundedString("name", MAX_RELAY_NAME);
export const relayCodeSchema = boundedString("code", 200);
export const relaySlotSchema = boundedString("slot", MAX_RELAY_ID);

/** A sync file as a listing gave it: a device id, a file name and a version, each short (`isRelayId`, `isFileName` judge them). */
export const syncFileSchema = v.strictObject(
  {
    device: relayDeviceSchema,
    name: relayNameSchema,
    version: v.nullable(boundedString("version", 64)),
  },
  "bad file",
);

export const switchSchema = v.boolean("bad switch");

/** A device's label for the relay's device list ("Windows-PC"): short UTF-8 text within `LABEL_BYTES`, which the keeper seals. */
export const labelSchema = v.pipe(
  v.string("bad label"),
  v.check((value) => utf8Length(value) <= LABEL_BYTES, "bad label"),
);

/** The consent the student agreed to before a join or create: only the version the app shows (`RELAY_CONSENT_VERSION`). */
export const consentSchema = v.literal(RELAY_CONSENT_VERSION, "bad consent");

/** A read's wait, at most the relay's longest request. */
export const waitSchema = positiveClamped(MAX_RELAY_REQUEST_MS, "wait");

export const relayTextSchema = boundedString("text", MAX_TEXT_BYTES);
