/**
 * What every page reader returns. A reader only says "ok" for a page it positively recognised: its anchors plus items, or a
 * known empty state. Anything else is a failure kind, never an empty value that looks like "nothing there".
 *
 * `signature` describes the page's structure without any of its content (counts of anchors, classes, forms, links; never text,
 * ids, URLs or values), so it can be logged, compared by the daily canary and attached to a bug report.
 */
export type ReadFailure = "login" | "no-access" | "not-found" | "unknown";

export interface ReadOk<T> {
  readonly kind: "ok";
  readonly value: T;
  readonly signature: string;
}

export interface ReadFailed {
  readonly kind: ReadFailure;
  readonly signature: string;
}

export type Read<T> = ReadOk<T> | ReadFailed;

export function readOk<T>(value: T, signature: string): ReadOk<T> {
  return { kind: "ok", value, signature };
}

/** Assignable to `Read<T>` for any T. */
export function readFailed(kind: ReadFailure, signature: string): ReadFailed {
  return { kind, signature };
}
