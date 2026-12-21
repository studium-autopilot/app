/**
 * Whether the connector may store something new. D1 Free holds 500 MB per database, and the students already linked must keep
 * room to upload and connect (docs/connector.md › Limits): new links stop at `MAX_LINKS`, and nothing new is stored past
 * `FULL_BYTES` or while D1 doesn't say how big the database is, each with a line an alert watches.
 */
import type { ServerDeps } from "../deps";

/** Links in all: 1.5 times the plan's worst case of 2,000 connected students, and few enough that all at their caps fit D1. */
export const MAX_LINKS = 3_000;
/**
 * New links a UTC day (D1's day), for everyone together; a link deleted and made again counts again. The 3,000 places take at
 * least 10 days to fill, whoever has the invite, while the plan's 2,000 students fit in 7; making them writes 300 × 7 = 2,100 rows,
 * 2.1 % of D1's day (docs/connector.md › Limits).
 */
export const LINKS_PER_DAY = 300;
/**
 * Of those, links made without an attestation (`open`, a proof of work; A039): anyone with a processor can give one, so a script
 * could take the day's links. This cap keeps such a day to 20 of the 300 for everyone else, and its alert (`open_links_today`)
 * says so, so `LINK_OPEN` can go off.
 */
export const OPEN_LINKS_PER_DAY = 20;
/**
 * D1 Free holds 500 MB per database, read as 500,000,000 bytes (the stricter reading); past 400,000,000 nothing new is stored.
 * 3,000 links at their caps take 332 MB, so the students already linked keep room (docs/connector.md › Limits).
 */
export const FULL_BYTES = 400_000_000;

/**
 * The links and bytes stored when there is room for more, else null after the alert line: past `FULL_BYTES`, or the size not
 * reported, which would otherwise switch the check off without a word.
 */
export async function roomLeft(
  deps: Pick<ServerDeps, "store" | "alert">,
): Promise<{ links: number; bytes: number } | null> {
  const { links, bytes } = await deps.store.usage();
  if (bytes === null) {
    deps.alert?.({ alert: "size_unknown" });
    return null;
  }
  if (bytes >= FULL_BYTES) {
    deps.alert?.({ alert: "connector_full", links, bytes });
    return null;
  }
  return { links, bytes };
}
