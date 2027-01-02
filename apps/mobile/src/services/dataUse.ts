/**
 * What refreshing may cost the student: dates, timetables and what is new are a few pages and come over any network. Files are what
 * uses up mobile data, so there the app loads only those of a usual script's size by itself, and none while the student saves data.
 * The others are listed as always; a tap loads one over any network, and the next refresh in a Wi-Fi the rest.
 */
export type DataUse = "free" | "metered" | "saving";

/** Slides and exercise sheets are smaller; what is bigger is mostly a scanned book or a video. */
export const METERED_FILE_MAX_BYTES = 10_000_000;

/** The biggest file a refresh loads by itself over this network. */
export function fileLimit(use: DataUse): number {
  if (use === "saving") return 0;
  return use === "metered" ? METERED_FILE_MAX_BYTES : Number.POSITIVE_INFINITY;
}
