/**
 * Names on disk. Files are `<Code> <ILIAS title>.<ext>` (just the title without a module), folders keep their ILIAS title, the
 * top folder of a module is `<Code> <catalog title>`. Every name loses a join password (`withoutPassword`, strong markers only)
 * and goes through `safeFileName`: no "/", ":" or control characters, no leading dot, at most 120 characters and 240 bytes.
 * Siblings never share a name; APFS compares names case- and normalisation-insensitively, so `nameKey` does too.
 */
import {
  nfc,
  printedModuleCode,
  startsWithCode,
  withoutPassword,
  type ModuleCode,
  type ProgrammeCatalog,
} from "@studium-autopilot/core";
import { safeFileName } from "../ilias/fileName";

const MAX_CHARS = 120;
const MAX_BYTES = 240;

const idFallback = (id: string) => `ILIAS ${id.replace(/[^A-Za-z0-9._-]/g, "-")}`;

/** What a file's name needs of the student's catalog: how its handbook prints a prefixed code (`printedModuleCode`). */
export type NamingCatalog = Pick<ProgrammeCatalog, "codePrefix" | "composition">;

/**
 * `<Code> <title>.<ext>`; the code isn't doubled when the title already starts with it as a word of its own, whole or as its
 * handbook prints it ("MA-01 Folien" for MEW-MA-01).
 */
export function documentFileName(
  moduleCode: ModuleCode | null,
  title: string,
  extension: string | null,
  id: string,
  catalog: NamingCatalog,
): string {
  const clean = withoutPassword(title);
  const base = clean || idFallback(id);
  const prefixed = moduleCode && !namesModule(base, moduleCode, catalog) ? `${moduleCode} ${base}` : base;
  return safeFileName(prefixed, extension, idFallback(id));
}

export function folderName(title: string, id: string): string {
  return safeFileName(withoutPassword(title), null, idFallback(id));
}

export function moduleFolderName(moduleCode: ModuleCode, moduleTitle: string): string {
  return safeFileName(`${moduleCode} ${moduleTitle}`, null, moduleCode);
}

function namesModule(title: string, moduleCode: ModuleCode, catalog: NamingCatalog): boolean {
  const printed = printedModuleCode(catalog, moduleCode);
  return startsWithCode(title, moduleCode) || (printed !== null && startsWithCode(title, printed));
}

/** Comparison key of a name on a case-insensitive file system. */
export function nameKey(name: string): string {
  return nfc(name).toLowerCase();
}

function splitExtension(name: string): { base: string; tail: string } {
  const match = /^(.+?)(\.[A-Za-z0-9]{1,10})$/.exec(name);
  return match ? { base: match[1] ?? name, tail: match[2] ?? "" } : { base: name, tail: "" };
}

/** `name`, or `name (2)`, `(3)` … before the extension, whichever no sibling has; the length limit still holds. */
export function uniqueName(name: string, taken: ReadonlySet<string>): string {
  if (!taken.has(nameKey(name))) return name;
  const { base, tail } = splitExtension(name);
  for (let n = 2; ; n++) {
    const suffix = ` (${n})${tail}`;
    const room = { maxChars: MAX_CHARS - suffix.length, maxBytes: MAX_BYTES - suffix.length };
    const candidate = safeFileName(base, null, "ILIAS", room) + suffix;
    if (!taken.has(nameKey(candidate))) return candidate;
  }
}

/** "B110 Folien.pdf" → "B110 Folien (neue Fassung).pdf": a new version next to a file the student changed. */
export function newVersionName(name: string): string {
  return withSuffix(name, "neue Fassung");
}

function withSuffix(name: string, words: string): string {
  const { base, tail } = splitExtension(name);
  const suffix = ` (${words})${tail}`;
  return (
    safeFileName(base, null, "ILIAS", { maxChars: MAX_CHARS - suffix.length, maxBytes: MAX_BYTES - suffix.length }) +
    suffix
  );
}

/** "B110 Folien.pdf" → "B110 Folien (mit Notizen).pdf": on the student's server, their version beside the file as it is now. */
export function annotatedName(name: string): string {
  return withSuffix(name, "mit Notizen");
}

/** True when `name` is `desired` or one of its numbered variants, so a stored name survives a rerun of the allocation. */
export function isVariantOf(name: string, desired: string): boolean {
  if (nameKey(name) === nameKey(desired)) return true;
  const own = splitExtension(name);
  const wanted = splitExtension(desired);
  const number = / \(\d+\)$/.exec(own.base);
  if (!number || nameKey(own.tail) !== nameKey(wanted.tail)) return false;
  const stripped = nameKey(own.base.slice(0, number.index));
  const full = nameKey(wanted.base);
  // A numbered name at the length limit had its base cut to make room for the number.
  return stripped === full || (name.length >= MAX_CHARS - 12 && full.startsWith(stripped));
}

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  "application/pdf": "pdf",
  "application/zip": "zip",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.ms-powerpoint": "ppt",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "text/plain": "txt",
  "text/csv": "csv",
  "text/html": "html",
  "image/png": "png",
  "image/jpeg": "jpg",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "audio/mpeg": "mp3",
};

/** The extension of a download: the announced file name, else the listing's, else the content type. */
export function downloadExtension(fileName: string | null, listed: string | null, contentType: string): string | null {
  const announced = /\.([A-Za-z0-9]{1,10})$/.exec(fileName ?? "")?.[1];
  const typed = CONTENT_TYPES[contentType.split(";")[0]?.trim().toLowerCase() ?? ""];
  return (announced ?? listed ?? typed ?? null)?.toLowerCase() ?? null;
}

export function extensionOf(name: string): string | null {
  return splitExtension(name).tail.slice(1).toLowerCase() || null;
}
