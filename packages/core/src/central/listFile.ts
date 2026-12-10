/**
 * The one parser behind every list file of the central data: check the file frame (`schema`, the list, its size), then each entry
 * on its own. A bad entry is dropped with a reason and never takes the file down; the first entry with an id owns it.
 */
import * as v from "valibot";
import { ENTRY_ID } from "./fields";

/** Why one entry was dropped: the field (dotted path, "" for the entry as a whole) and a short code. */
export interface RejectedEntry {
  index: number;
  id?: string;
  field: string;
  code: string;
}

export interface ParsedList<T> {
  entries: T[];
  rejected: RejectedEntry[];
}

export type FileRejection = "not-object" | "schema-version" | "no-list" | "too-many-entries";

export type ListParse<T> = { ok: true; list: ParsedList<T> } | { ok: false; reason: FileRejection };

export interface ListFileSpec<TSchema extends v.GenericSchema> {
  /** Name of the list in the file, e.g. `termine`. */
  key: string;
  maxEntries: number;
  entry: TSchema;
  /** What makes two entries the same (the first owns it); default: a valid `id`. */
  idOf?: (entry: Record<string, unknown>) => string | undefined;
}

const CODE = /^[a-z][a-z0-9-]*$/;

export function parseListFile<TSchema extends v.GenericSchema>(
  json: unknown,
  spec: ListFileSpec<TSchema>,
): ListParse<v.InferOutput<TSchema>> {
  if (!isPlainObject(json)) return { ok: false, reason: "not-object" };
  if (json.schema !== 1) return { ok: false, reason: "schema-version" };
  const raw = json[spec.key];
  if (!Array.isArray(raw)) return { ok: false, reason: "no-list" };
  if (raw.length > spec.maxEntries) return { ok: false, reason: "too-many-entries" };

  const entries: v.InferOutput<TSchema>[] = [];
  const rejected: RejectedEntry[] = [];
  const seen = new Set<string>();
  raw.forEach((item: unknown, index) => {
    const id = isPlainObject(item) ? (spec.idOf ?? idOf)(item) : undefined;
    if (id !== undefined && seen.has(id)) {
      rejected.push({ index, id, field: "id", code: "duplicate-id" });
      return;
    }
    if (id !== undefined) seen.add(id);
    const result = v.safeParse(spec.entry, withoutBlanks(item));
    if (result.success) entries.push(result.output);
    else rejected.push({ index, ...(id !== undefined ? { id } : {}), ...reasonOf(result.issues[0]) });
  });

  return { ok: true, list: { entries, rejected } };
}

/** v1 writes "" (and sometimes null) for an absent optional value; both mean the key is not there. Applied to nested objects too. */
export function withoutBlanks(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((item) => (isPlainObject(item) ? withoutBlanks(item) : item));
  if (!isPlainObject(value)) return value;
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    if (item === "" || item === null) continue;
    out[key] = isPlainObject(item) || Array.isArray(item) ? withoutBlanks(item) : item;
  }
  return out;
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function idOf(entry: Record<string, unknown>): string | undefined {
  return typeof entry.id === "string" && ENTRY_ID.test(entry.id) ? entry.id : undefined;
}

function reasonOf(issue: v.BaseIssue<unknown> | undefined): { field: string; code: string } {
  if (!issue) return { field: "", code: "invalid" };
  const field = (issue.path ?? [])
    .map((item) => String(item.key))
    .join(".");
  // A missing key is reported with the message of the object around it; say what happened instead.
  if (issue.input === undefined) return { field, code: "missing" };
  return { field, code: CODE.test(issue.message) ? issue.message : "invalid" };
}
