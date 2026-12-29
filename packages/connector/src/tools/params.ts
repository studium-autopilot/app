/**
 * Tool parameters, declared once: the declaration gives the advertised JSON Schema and the reader of the arguments. Advertised
 * flat (string enums, no `default`, no bounds a client might hide or enforce), read tolerantly: `null` is "left out", "7" is 7,
 * "true" is true, arguments sent as a JSON string are decoded, and a number past a bound is clamped and said so. What has no
 * clear meaning is refused by name: an unknown argument would otherwise drop a filter and answer with everything. A `text` is
 * the one kind that may be required, and its caps are checked here, before a tool parses it.
 */
import {
  isModuleCode,
  parseChapterIds,
  parseDeckIds,
  parseNoteIds,
  utf8Length,
  type Clock,
  type IsoDate,
  type ModuleCode,
} from "@studium-autopilot/core";
import { CARD_ERRORS } from "../cards/cardText";
import { readDay } from "../format";
import { DELETE_ERRORS } from "../plan/deleteText";
import { PLAN_ERRORS } from "../plan/planText";
import { ERRORS } from "../text";
import { toolError, type ToolError } from "./result";

export type Param =
  | { kind: "integer"; min: number; max: number; fallback: number; description: string }
  | { kind: "day"; description: string }
  | { kind: "module"; description: string }
  | { kind: "boolean"; description: string }
  | { kind: "choice"; values: readonly string[]; fallback: string; description: string }
  /**
   * Free text, required unless `optional`: at most `maxBytes` UTF-8 bytes and `maxLines` lines (a final line break starts none).
   * An optional one left out or blank reads as "".
   */
  | { kind: "text"; maxBytes?: number; maxLines?: number; optional?: true; description: string }
  /**
   * JSON of one object or a list of objects: advertised as that, since models write nested JSON more surely than JSON inside a
   * string, and read as either. The tool reads its form. At most `maxBytes` UTF-8 bytes.
   */
  | { kind: "json"; of: "object" | "array"; maxBytes: number; optional?: true; description: string }
  /** One module code in any spelling (`b 110`, `B-110`), checked as a code: no snapshot is opened to look up a name. */
  | { kind: "moduleCode"; description: string }
  /** Chapter ids separated by commas or spaces (`parseChapterIds`), or a list of them; each once, in their order. */
  | { kind: "chapterIds"; description: string }
  /** Deck ids separated by commas or spaces (`parseDeckIds`), or a list of them; each once, in their order. */
  | { kind: "deckIds"; description: string }
  /** Note ids likewise (`parseNoteIds`). */
  | { kind: "noteIds"; description: string };

export type Params = Readonly<Record<string, Param>>;

/** What a tool receives: integers, days (null: left out), module words (empty: left out), booleans and choices. */
export interface Arguments {
  integer(name: string): number;
  day(name: string): IsoDate | null;
  modules(name: string): readonly string[];
  flag(name: string): boolean;
  choice(name: string): string;
  /** A text, as sent; "" for an optional one left out. */
  text(name: string): string;
  /** The JSON as sent, parsed; undefined for an optional one left out. */
  json(name: string): unknown;
  /** A module code as `isModuleCode` reads it, or null when left out. */
  moduleCode(name: string): ModuleCode | null;
  /** Chapter ids as written (empty: left out). */
  chapterIds(name: string): readonly string[];
  /** Deck ids as written (empty: left out). */
  deckIds(name: string): readonly string[];
  /** Note ids as written (empty: left out). */
  noteIds(name: string): readonly string[];
  /** A number was outside its range and was clamped. */
  clamped: boolean;
}

const isRequired = (param: Param) => (param.kind === "text" || param.kind === "json") && param.optional !== true;

export function inputSchema(params: Params): Record<string, unknown> {
  const property = (param: Param) => {
    if (param.kind === "integer") return { type: "integer", description: param.description };
    if (param.kind === "boolean") return { type: "boolean", description: param.description };
    if (param.kind === "choice") return { type: "string", enum: param.values, description: param.description };
    if (param.kind === "json")
      return {
        type: param.of,
        ...(param.of === "array" ? { items: { type: "object" } } : {}),
        description: param.description,
      };
    return { type: "string", description: param.description };
  };
  const required = Object.entries(params)
    .filter(([, param]) => isRequired(param))
    .map(([name]) => name);
  return {
    type: "object",
    properties: Object.fromEntries(Object.entries(params).map(([name, param]) => [name, property(param)])),
    ...(required.length ? { required } : {}),
  };
}

type Read = { ok: true; value: unknown; clamped?: boolean } | { ok: false; error: ToolError };
const fail = (message: { message: string; hint: string }): Read => ({
  ok: false,
  error: toolError("invalid_argument", message),
});

function readInteger(name: string, raw: unknown, param: Extract<Param, { kind: "integer" }>): Read {
  const number = typeof raw === "string" && raw.trim() !== "" ? Number(raw) : raw;
  if (typeof number !== "number" || !Number.isInteger(number))
    return fail(ERRORS.wrongType(name, `a whole number from ${param.min} to ${param.max}`));
  const value = Math.min(param.max, Math.max(param.min, number));
  return { ok: true, value, clamped: value !== number };
}

function readFlag(name: string, raw: unknown): Read {
  if (typeof raw === "boolean") return { ok: true, value: raw };
  const text = typeof raw === "string" || typeof raw === "number" ? String(raw).trim().toLowerCase() : "";
  if (["true", "yes", "1"].includes(text)) return { ok: true, value: true };
  if (["false", "no", "0"].includes(text)) return { ok: true, value: false };
  return fail(ERRORS.wrongType(name, "true or false"));
}

function readModules(name: string, raw: unknown): Read {
  const parts =
    typeof raw === "string"
      ? [raw]
      : Array.isArray(raw) && raw.every((item) => typeof item === "string")
        ? (raw as string[])
        : null;
  if (parts === null) return fail(ERRORS.wrongType(name, "a module code or name"));
  return {
    ok: true,
    value: parts
      .flatMap((part) => part.split(/[,;]/))
      .map((part) => part.trim())
      .filter(Boolean),
  };
}

/** Lines as `readSentDeck` counts them: CRLF and CR are line breaks too, and a final one starts no line. */
function lineCount(text: string): number {
  if (text === "") return 0;
  const breaks = text.match(/\r\n?|\n/g)?.length ?? 0;
  return /(?:\r\n?|\n)$/.test(text) ? breaks : breaks + 1;
}

function readText(name: string, raw: unknown, param: Extract<Param, { kind: "text" }>): Read {
  if (typeof raw !== "string") return fail(ERRORS.wrongType(name, "text"));
  if (raw.trim() === "") return param.optional ? { ok: true, value: "" } : fail(ERRORS.required(name));
  const bytes = param.maxBytes === undefined ? 0 : utf8Length(raw);
  if (param.maxBytes !== undefined && bytes > param.maxBytes)
    return fail(ERRORS.tooLong(name, `${param.maxBytes} bytes`, `${bytes} bytes`));
  const lines = param.maxLines === undefined ? 0 : lineCount(raw);
  if (param.maxLines !== undefined && lines > param.maxLines)
    return fail(ERRORS.tooLong(name, `${param.maxLines} lines`, `${lines} lines`));
  return { ok: true, value: raw };
}

function readJson(name: string, raw: unknown, param: Extract<Param, { kind: "json" }>): Read {
  let value = raw;
  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw) as unknown;
    } catch (error) {
      return fail(ERRORS.notJson(name, error instanceof Error ? error.message : ""));
    }
  }
  const fits = param.of === "array" ? Array.isArray(value) : typeof value === "object" && !Array.isArray(value);
  if (!fits || value === null) return fail(ERRORS.wrongType(name, param.of === "array" ? "a list" : "an object"));
  const bytes = utf8Length(JSON.stringify(value));
  return bytes > param.maxBytes
    ? fail(ERRORS.tooLong(name, `${param.maxBytes} bytes`, `${bytes} bytes`))
    : { ok: true, value };
}

/**
 * A code as the read tools take one (`b 110`, `B-110`, `sq100`), QDS's own spelling with a small final letter (`QDS-EC1a`), and a
 * code a handbook prints with a space (`GEO 21`). Only codes: without the snapshot there is no catalog to find a name in.
 */
function readModuleCode(name: string, raw: unknown): Read {
  if (typeof raw !== "string") return fail(ERRORS.wrongType(name, "a module code"));
  const text = raw.replace(/\s+/g, "");
  if (text === "") return { ok: true, value: null };
  const upper = text.toUpperCase();
  const qds = upper
    .replace(/^QDS-?/, "QDS-")
    .replace(/(\d)([A-Z])$/, (_, digit: string, letter: string) => `${digit}${letter.toLowerCase()}`);
  const spaced = raw.trim().replace(/\s+/g, " ");
  const candidates = [text, spaced, upper, upper.replace(/[._-]+/g, ""), qds];
  const code = candidates.find((candidate) => isModuleCode(candidate));
  return code === undefined ? fail(ERRORS.notModuleCode(name, raw)) : { ok: true, value: code };
}

function readChapterIds(name: string, raw: unknown): Read {
  const parts =
    typeof raw === "string"
      ? [raw]
      : Array.isArray(raw) && raw.every((item) => typeof item === "string")
        ? (raw as string[])
        : null;
  if (parts === null) return fail(ERRORS.wrongType(name, "chapter ids separated by commas"));
  const read = parseChapterIds(parts.join(","));
  return read.kind === "ok" ? { ok: true, value: read.ids } : fail(PLAN_ERRORS.badChapterId(name, read.token));
}

function readIds(name: string, raw: unknown, kind: "deckIds" | "noteIds"): Read {
  const parts =
    typeof raw === "string"
      ? [raw]
      : Array.isArray(raw) && raw.every((item) => typeof item === "string")
        ? (raw as string[])
        : null;
  const what = kind === "deckIds" ? "deck" : "note";
  if (parts === null) return fail(ERRORS.wrongType(name, `${what} ids separated by commas`));
  const read = (kind === "deckIds" ? parseDeckIds : parseNoteIds)(parts.join(","));
  if (read.kind === "ok") return { ok: true, value: read.ids };
  return fail((kind === "deckIds" ? DELETE_ERRORS.badDeckId : CARD_ERRORS.badNoteId)(name, read.token));
}

function readParam(name: string, raw: unknown, param: Param, clock: Clock): Read {
  switch (param.kind) {
    case "integer":
      return readInteger(name, raw, param);
    case "boolean":
      return readFlag(name, raw);
    case "module":
      return readModules(name, raw);
    case "text":
      return readText(name, raw, param);
    case "json":
      return readJson(name, raw, param);
    case "moduleCode":
      return readModuleCode(name, raw);
    case "chapterIds":
      return readChapterIds(name, raw);
    case "deckIds":
    case "noteIds":
      return readIds(name, raw, param.kind);
    case "day": {
      const day = typeof raw === "string" ? readDay(raw, clock) : null;
      return day === null
        ? fail(ERRORS.badDay(name, typeof raw === "string" ? raw : JSON.stringify(raw)))
        : { ok: true, value: day };
    }
    case "choice": {
      // A number where a choice is one (`share: 60`) is that choice.
      const text = typeof raw === "string" || typeof raw === "number" ? String(raw).trim().toLowerCase() : "";
      const value = param.values.find((choice) => choice === text);
      return value === undefined
        ? fail(ERRORS.badChoice(name, typeof raw === "string" ? raw : JSON.stringify(raw), param.values))
        : { ok: true, value };
    }
  }
}

/** Arguments as sent (object, JSON text of one, null or absent) → `Arguments`, or the first problem as a tool error. */
export function readArguments(
  params: Params,
  raw: unknown,
  clock: Clock,
): { ok: true; args: Arguments } | { ok: false; error: ToolError } {
  const accepted = Object.keys(params);
  let input: unknown = raw ?? {};
  if (typeof input === "string") {
    try {
      input = input.trim() === "" ? {} : (JSON.parse(input) as unknown);
    } catch {
      return { ok: false, error: toolError("invalid_argument", ERRORS.argumentsNotObject(accepted)) };
    }
  }
  if (typeof input !== "object" || input === null || Array.isArray(input))
    return { ok: false, error: toolError("invalid_argument", ERRORS.argumentsNotObject(accepted)) };
  const entries = Object.entries(input as Record<string, unknown>);
  const unknown = entries.map(([key]) => key).filter((key) => !Object.hasOwn(params, key));
  if (unknown.length)
    return { ok: false, error: toolError("invalid_argument", ERRORS.unknownArguments(unknown.slice(0, 5), accepted)) };
  const values = new Map<string, unknown>();
  let clamped = false;
  for (const [name, value] of entries) {
    const param = params[name];
    if (value === null || value === undefined || param === undefined) continue;
    const read = readParam(name, value, param, clock);
    if (!read.ok) return read;
    values.set(name, read.value);
    clamped ||= read.clamped === true;
  }
  const missing = Object.entries(params).find(([name, param]) => isRequired(param) && !values.has(name));
  if (missing) return { ok: false, error: toolError("invalid_argument", ERRORS.required(missing[0])) };
  const spec = (name: string) => {
    const param = params[name];
    if (!param) throw new Error(`No parameter ${name}`);
    return param;
  };
  return {
    ok: true,
    args: {
      clamped,
      integer: (name) =>
        (values.get(name) as number | undefined) ?? (spec(name) as Extract<Param, { kind: "integer" }>).fallback,
      day: (name) => (values.get(name) as IsoDate | undefined) ?? null,
      modules: (name) => (values.get(name) as string[] | undefined) ?? [],
      flag: (name) => (values.get(name) as boolean | undefined) ?? false,
      choice: (name) =>
        (values.get(name) as string | undefined) ?? (spec(name) as Extract<Param, { kind: "choice" }>).fallback,
      text: (name) => (spec(name).kind === "text" ? ((values.get(name) as string | undefined) ?? "") : ""),
      json: (name) => values.get(name),
      moduleCode: (name) => (values.get(name) as ModuleCode | null | undefined) ?? null,
      chapterIds: (name) => (values.get(name) as string[] | undefined) ?? [],
      deckIds: (name) => (values.get(name) as string[] | undefined) ?? [],
      noteIds: (name) => (values.get(name) as string[] | undefined) ?? [],
    },
  };
}
