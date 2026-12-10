/**
 * A carrier's copy of another device's month (docs/sync.md › Carrying): `carried-2026-11.jsonl` beside the folder's own
 * `learning-2026-11.jsonl`, in the same text format (core `encodeEventFile`). Only the folder's own device writes the own name and
 * only carriers write the copy's, so whether a file is its device's own is a fact of its path. Every sync build before the copy
 * skips the name (it knows only the own one) without a problem.
 */
import { monthOfEventFile } from "@studium-autopilot/core";

const COPY_FILE = /^carried-(\d{4})-(\d{2})\.jsonl$/;

export const copyFileName = (month: string): string => `carried-${month}.jsonl`;

/** The month of a copy's name, or null for any other name. */
export function monthOfCopyFile(name: string): string | null {
  const match = COPY_FILE.exec(name);
  return match ? `${match[1]}-${match[2]}` : null;
}

/** The month of a month file, its folder's own or a carrier's copy; null for any other name. */
export const monthOfFile = (name: string): string | null => monthOfEventFile(name) ?? monthOfCopyFile(name);
