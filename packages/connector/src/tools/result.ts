/**
 * Tool results. Some clients show only the text and others only `structuredContent`, so a success carries the same JSON in
 * both. Every expected failure is an `isError` result with a closed code and a recovery hint, never a protocol error (Cursor
 * shows those as a bare "Tool execution error"); errors carry text only, since `structuredContent` must match the tool's
 * output schema. An error's message and hint are cleaned like any result: a hint may quote titles from the snapshot. Results stay
 * under a byte cap: Claude Code saves larger ones to a file the agent may not read.
 */
import { utf8Length } from "@studium-autopilot/core";
import { cleanJson } from "../sanitize";
import type { ErrorCode } from "../text";

/** UTF-8 bytes; Claude Code's limit is about 25,000 tokens, so this leaves room. */
export const MAX_RESULT_BYTES = 24_000;

/** A line of the agent's own text that a tool names: its number, what became of it, and an excerpt so the agent finds it. */
export interface LineReport {
  line: number;
  problem: string;
  text: string;
}

export interface ToolError {
  code: ErrorCode;
  message: string;
  hint: string;
  retry_after?: number;
  /** `send_flashcards`: the lines that would be lost. */
  lines?: LineReport[];
}

export const toolError = (code: ErrorCode, text: { message: string; hint: string }, extra: { retry_after?: number; lines?: LineReport[] } = {}): ToolError => ({
  code,
  message: text.message,
  hint: text.hint,
  ...extra,
});

export type Json = Record<string, unknown>;

export type ToolOutcome = { ok: true; value: Json } | { ok: false; error: ToolError };

export interface CallToolResult {
  content: { type: "text"; text: string }[];
  structuredContent?: Json;
  isError?: true;
}

export function callResult(outcome: ToolOutcome): CallToolResult {
  if (!outcome.ok) return { content: [{ type: "text", text: JSON.stringify({ error: cleanJson(outcome.error) }) }], isError: true };
  return { content: [{ type: "text", text: JSON.stringify(outcome.value) }], structuredContent: outcome.value };
}

/** Core's count, as every byte cap uses it (`core/text`). */
export { utf8Length };

export const size = (json: Json) => utf8Length(JSON.stringify(json));

/** The largest of `counts` (ascending) for which `fits` holds, or the first. */
export function largest(counts: readonly number[], fits: (count: number) => boolean): number {
  let low = 0;
  let high = counts.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (fits(counts[middle] as number)) low = middle;
    else high = middle - 1;
  }
  return counts[low] as number;
}

/**
 * `value` with its list `key` cut by whole entries until the JSON fits, then `truncated` and the follow-up call `next(first
 * entry left out)`. A list that fits is returned as is.
 */
export function fitList<T>(value: Json, key: string, next: (firstLeftOut: T) => string, max = MAX_RESULT_BYTES): Json {
  const list = value[key] as readonly T[] | undefined;
  if (!list || size(value) <= max) return value;
  const cut = (count: number): Json => ({ ...value, [key]: list.slice(0, count), truncated: true, next: next(list[count] as T) });
  return cut(largest([...list.keys()], (count) => size(cut(count)) <= max));
}

/**
 * Like `fitList`, but cut only where `group` changes (a day), so the follow-up call from the first group left out repeats nothing.
 * Only when not even the first group fits is it cut inside it.
 */
export function fitGroups<T>(value: Json, key: string, group: (entry: T) => string, next: (firstGroupLeftOut: string) => string, max = MAX_RESULT_BYTES): Json {
  const list = value[key] as readonly T[] | undefined;
  if (!list || size(value) <= max) return value;
  const starts = [...list.keys()].filter((i) => i > 0 && group(list[i] as T) !== group(list[i - 1] as T));
  const cut = (count: number): Json => ({ ...value, [key]: list.slice(0, count), truncated: true, next: next(group(list[count] as T)) });
  if (!starts.length || size(cut(starts[0] as number)) > max) return fitList(value, key, (left: T) => next(group(left)), max);
  return cut(largest(starts, (count) => size(cut(count)) <= max));
}
