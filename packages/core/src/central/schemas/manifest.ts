/**
 * `manifest.json` v1: what the central data currently holds (checksum and size per file), plus the emergency stop (`pause`) and a
 * short notice (`hinweis`). Plugin update fields (`plugin_aktuell`, `release`, `beta`) are ignored: the app updates via the store.
 */
import * as v from "valibot";
import { checkedDate, flag, optionalLine, sha256Hex } from "../fields";
import { isPlainObject, withoutBlanks } from "../listFile";

/**
 * The files of the contract the app reads, with the largest size a device accepts for each. The manifest lists more
 * (`unterlagen` for the Obsidian plugin); unknown names are ignored.
 */
export const CENTRAL_FILE_LIMITS = {
  "termine.json": 1_000_000,
  "semester.json": 262_144,
  "veranstaltungen.json": 1_500_000,
  "kapitel.json": 524_288,
  "angebote.json": 524_288,
  "literatur.json": 524_288,
  "quellen.json": 65_536,
} as const;

export type CentralFileName = keyof typeof CENTRAL_FILE_LIMITS;
export const CENTRAL_FILE_NAMES = Object.keys(CENTRAL_FILE_LIMITS) as CentralFileName[];
export const MANIFEST_MAX_BYTES = 16_384;

export interface ManifestFile {
  sha256: string;
  size: number;
}

export interface Manifest {
  files: Partial<Record<CentralFileName, ManifestFile>>;
  /** Emergency stop: no device applies anything while set. */
  paused: boolean;
  notice?: string;
}

export type ManifestRejection = "not-object" | "schema-version" | "created" | "files" | "file-entry";

const header = v.object({
  schema: v.literal(1, "schema-version"),
  erstellt: v.pipe(
    v.string("created"),
    v.check((value) => v.is(checkedDate, value), "created"),
  ),
  pause: flag,
  hinweis: v.fallback(optionalLine(200), undefined),
});

export function parseManifest(
  json: unknown,
): { ok: true; manifest: Manifest } | { ok: false; reason: ManifestRejection } {
  if (!isPlainObject(json)) return { ok: false, reason: "not-object" };
  const head = v.safeParse(header, withoutBlanks(json));
  if (!head.success)
    return { ok: false, reason: head.issues[0].message === "schema-version" ? "schema-version" : "created" };
  if (!isPlainObject(json.dateien)) return { ok: false, reason: "files" };

  const files: Partial<Record<CentralFileName, ManifestFile>> = {};
  for (const name of CENTRAL_FILE_NAMES) {
    const listed: unknown = json.dateien[name];
    if (listed === undefined || listed === null) continue;
    const entry = fileEntry(listed, CENTRAL_FILE_LIMITS[name]);
    // A malformed checksum line means the export itself is broken: trust none of it.
    if (!entry) return { ok: false, reason: "file-entry" };
    files[name] = entry;
  }

  return {
    ok: true,
    manifest: { files, paused: head.output.pause, ...(head.output.hinweis ? { notice: head.output.hinweis } : {}) },
  };
}

function fileEntry(value: unknown, maxBytes: number): ManifestFile | null {
  if (!isPlainObject(value) || !v.is(sha256Hex, value.sha256)) return null;
  const size = value.groesse;
  if (typeof size !== "number" || !Number.isInteger(size) || size < 1 || size > maxBytes) return null;
  return { sha256: value.sha256, size };
}
