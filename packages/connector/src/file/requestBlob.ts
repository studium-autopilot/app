/**
 * What an assistant asked for with `get_document` (docs/connector.md › Files): a document of the student's and, optionally, a range
 * of its pages. The server seals it under K while the call holds K, and the device opens it after it listed the link's waiting
 * requests, so a copy of D1 holds no document id. Its id is an HMAC under K of the link, the document and the pages: the same file
 * asked for again within the copy's hour finds the copy and wakes no phone, and the id says nothing of the document to whoever
 * carries it (Apple's and Google's push servers, the log) without K.
 */
import { base64url } from "../bytes";
import type { ConnectorCrypto, Platform } from "../crypto";
import { openJson, sealJson, SEALED_JSON_OVERHEAD, type JsonOpenPlatform, type JsonSealPlatform } from "./sealedJson";

export const FILE_REQUEST_VERSION = 1;
/** As the text pack's directory caps a document id (`text/textDirectory.ts`). */
export const MAX_DOCUMENT_ID = 100;
/** The highest page a range may name, as the text pack's. */
export const MAX_PAGE = 9_999;
/** The sealed request at its largest: the longest id with every character escaped (`\u0000`), the widest range, the JSON around them. */
export const MAX_SEALED_REQUEST_BYTES = SEALED_JSON_OVERHEAD + 6 * MAX_DOCUMENT_ID + 40;

/** First and last page, counted from 1, `first <= last`. */
export type PageRange = readonly [first: number, last: number];

export interface FileRequest {
  /** The document's id, as the text pack's directory names it (ILIAS's id of the file). */
  document: string;
  /** Only these pages; null: the whole file. */
  pages: PageRange | null;
}

const associatedData = (linkId: string, requestId: string) =>
  `studium-autopilot file request v${FILE_REQUEST_VERSION}\n${linkId}\n${requestId}`;

const isPage = (value: unknown): value is number =>
  typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= MAX_PAGE;

/** The request as JSON holds it, or null when it isn't one. */
export function readFileRequest(value: unknown): FileRequest | null {
  if (typeof value !== "object" || value === null) return null;
  const { document, pages } = value as Record<string, unknown>;
  if (typeof document !== "string" || document.length === 0 || document.length > MAX_DOCUMENT_ID) return null;
  if (pages === null) return { document, pages: null };
  if (!Array.isArray(pages) || pages.length !== 2) return null;
  const [first, last] = pages as unknown[];
  return isPage(first) && isPage(last) && first <= last ? { document, pages: [first, last] } : null;
}

/** `5-7`, or `5` for one page: how the tool reads it and the id names it. */
export const pagesText = (pages: PageRange): string =>
  pages[0] === pages[1] ? `${pages[0]}` : `${pages[0]}-${pages[1]}`;

export function sealFileRequest(
  platform: JsonSealPlatform,
  key: Uint8Array,
  linkId: string,
  requestId: string,
  request: FileRequest,
): Promise<Uint8Array> {
  if (readFileRequest(request) === null) throw new Error("Not a file request.");
  return sealJson(platform, key, FILE_REQUEST_VERSION, associatedData(linkId, requestId), {
    document: request.document,
    pages: request.pages,
  });
}

export type FileRequestOpen = { kind: "ok"; request: FileRequest } | { kind: "undecryptable" } | { kind: "invalid" };

/** The device's side: the request it was asked to answer. */
export async function openFileRequest(
  platform: JsonOpenPlatform,
  key: Uint8Array,
  linkId: string,
  requestId: string,
  blob: Uint8Array,
): Promise<FileRequestOpen> {
  const opened = await openJson(
    platform,
    key,
    FILE_REQUEST_VERSION,
    associatedData(linkId, requestId),
    blob,
    MAX_SEALED_REQUEST_BYTES,
  );
  if (opened.kind !== "ok") return opened;
  const request = readFileRequest(opened.value);
  return request === null ? { kind: "invalid" } : { kind: "ok", request };
}

/**
 * The request's id: 16 bytes of HMAC-SHA256 under K, as base64url, the shape of every id here. Only the server makes it (the app
 * has no HMAC to give), so the device never needs it but as the push and the listing name it.
 */
export async function fileRequestId(
  platform: Pick<Platform, "utf8Encode"> & { crypto: Pick<ConnectorCrypto, "hmacSha256"> },
  key: Uint8Array,
  linkId: string,
  request: FileRequest,
): Promise<string> {
  const pages = request.pages === null ? "all" : pagesText(request.pages);
  const mac = await platform.crypto.hmacSha256(
    key,
    platform.utf8Encode(`studium-autopilot file request id v1\n${linkId}\n${request.document}\n${pages}`),
  );
  return base64url(mac.subarray(0, 16));
}
