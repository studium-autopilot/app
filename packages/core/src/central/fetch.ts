/**
 * Fetching the central data: the manifest first (fresh every minute), then only the files whose checksum changed since this
 * device last applied them, each as `?v=<first 8 hex of its sha256>` so the CDN serves exactly that version. A file counts only
 * when its size and SHA-256 match the manifest; it comes back as JSON for `readCentralFile`. Files don't depend on each other:
 * each one succeeds or fails on its own, and the app replaces each in its own transaction. Nothing is retried here; the next
 * run fetches again.
 */
import type { Clock } from "../time/berlin";
import {
  CENTRAL_FILE_NAMES,
  MANIFEST_MAX_BYTES,
  parseManifest,
  type CentralFileName,
  type Manifest,
  type ManifestRejection,
} from "./schemas/manifest";

export const CENTRAL_BASE_URL = "https://studium-autopilot.github.io/ecoba-daten/v1/";
/** The central data's largest file is ~1.5 MB; anything beyond 4 MB is not the export. */
export const CENTRAL_MAX_BYTES = 4 * 1024 * 1024;

export interface HttpBytes {
  status: number;
  bytes: Uint8Array;
}

export interface CentralFetchDeps {
  /** A plain GET without cookies. May throw on network errors; that becomes `offline`. */
  get(url: string): Promise<HttpBytes>;
  /** Lower-case hex SHA-256 of the bytes (native). */
  sha256(bytes: Uint8Array): Promise<string> | string;
  utf8(bytes: Uint8Array): string;
  clock: Clock;
}

export type FileError =
  | { kind: "offline" }
  | { kind: "http"; status: number }
  | { kind: "size"; expected: number; actual: number }
  | { kind: "checksum" }
  | { kind: "json" };

export type FileOutcome =
  /** New content, verified against the manifest: read `json` and remember `sha256` for this file. */
  | { status: "updated"; sha256: string; json: unknown }
  /** Same checksum as the last applied version: nothing to do. */
  | { status: "unchanged"; sha256: string }
  /** The manifest doesn't list the file: keep the last state. */
  | { status: "absent" }
  /** Keep the last state and don't remember a checksum, so the next run tries again. */
  | { status: "failed"; error: FileError };

export type CentralFileOutcomes = Record<CentralFileName, FileOutcome>;

export type ManifestError =
  | { kind: "offline" }
  | { kind: "http"; status: number }
  | { kind: "too-large" }
  | { kind: "json" }
  | { kind: "rejected"; reason: ManifestRejection };

export type CentralFetchResult =
  | { kind: "ok"; manifest: Manifest; files: CentralFileOutcomes }
  /** The emergency stop is set: apply nothing, show the notice. */
  | { kind: "paused"; manifest: Manifest }
  | { kind: "failed"; error: ManifestError };

/** sha256 of the version of each file this device applied last. */
export type AppliedChecksums = Partial<Record<CentralFileName, string>>;

export async function fetchCentralData(deps: CentralFetchDeps, applied: AppliedChecksums): Promise<CentralFetchResult> {
  const minute = Math.floor(deps.clock.now() / 60_000);
  const response = await getSafely(deps, `${CENTRAL_BASE_URL}manifest.json?t=${minute}`);
  if (response === null) return { kind: "failed", error: { kind: "offline" } };
  if (response.status !== 200) return { kind: "failed", error: { kind: "http", status: response.status } };
  if (response.bytes.length > MANIFEST_MAX_BYTES) return { kind: "failed", error: { kind: "too-large" } };
  const json = parseJson(deps, response.bytes);
  if (json === INVALID) return { kind: "failed", error: { kind: "json" } };
  const parsed = parseManifest(json);
  if (!parsed.ok) return { kind: "failed", error: { kind: "rejected", reason: parsed.reason } };
  const manifest = parsed.manifest;
  if (manifest.paused) return { kind: "paused", manifest };

  const outcomes = await Promise.all(
    CENTRAL_FILE_NAMES.map(async (name) => [name, await fetchFile(deps, manifest, applied, name)] as const),
  );
  return { kind: "ok", manifest, files: Object.fromEntries(outcomes) as CentralFileOutcomes };
}

async function fetchFile(
  deps: CentralFetchDeps,
  manifest: Manifest,
  applied: AppliedChecksums,
  name: CentralFileName,
): Promise<FileOutcome> {
  const listed = manifest.files[name];
  if (!listed) return { status: "absent" };
  if (applied[name] === listed.sha256) return { status: "unchanged", sha256: listed.sha256 };

  const response = await getSafely(deps, `${CENTRAL_BASE_URL}${name}?v=${listed.sha256.slice(0, 8)}`);
  if (response === null) return { status: "failed", error: { kind: "offline" } };
  if (response.status !== 200) return { status: "failed", error: { kind: "http", status: response.status } };
  if (response.bytes.length !== listed.size) {
    return { status: "failed", error: { kind: "size", expected: listed.size, actual: response.bytes.length } };
  }
  if ((await deps.sha256(response.bytes)).toLowerCase() !== listed.sha256) {
    return { status: "failed", error: { kind: "checksum" } };
  }
  const json = parseJson(deps, response.bytes);
  if (json === INVALID) return { status: "failed", error: { kind: "json" } };
  return { status: "updated", sha256: listed.sha256, json };
}

async function getSafely(deps: CentralFetchDeps, url: string): Promise<HttpBytes | null> {
  try {
    return await deps.get(url);
  } catch {
    return null;
  }
}

const INVALID: unique symbol = Symbol("invalid");

function parseJson(deps: CentralFetchDeps, bytes: Uint8Array): unknown {
  try {
    return JSON.parse(stripBom(deps.utf8(bytes))) as unknown;
  } catch {
    return INVALID;
  }
}

function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}
