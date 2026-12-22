/**
 * Field schemas shared by the central data files (`ecoba-daten` v1). Every check carries a short reason code as its message, so a
 * dropped entry reports why. Text from the files is plain text (the UI never renders Markdown, HTML or auto-links), so cleaning
 * means invisible characters, whitespace and length; nothing is escaped.
 */
import * as v from "valibot";
import { isModuleCode } from "../moduleCode";
import { parseClock } from "../time/berlin";
import { daysBetween, isIsoDate, type IsoDate } from "../time/isoDate";
import { isSemesterName } from "../study/semester/semesterName";
import { cleanLine, truncate } from "../text";

export const ENTRY_ID = /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/;
const SHA256 = /^[0-9a-f]{64}$/;
const CLOCK = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const ISO_TIME = /^\d{4}-\d{2}-\d{2}(?:T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;
const FIRST_DATE = "2020-01-01";
const LAST_DATE = "2040-12-31";

/** Hosts (with subdomains) a source link may point to: the university and the student council of the faculty. */
export const SOURCE_LINK_DOMAINS: readonly string[] = ["uni-tuebingen.de", "ffwtuebingen.de"];

/** https, a host of letters, digits, dots and dashes only (so no user info, port, percent or backslash tricks), then a path. */
const LINK = /^https:\/\/([a-z0-9.-]+)(?:[/?#][^\s"'<>`\\]*)?$/i;
const LINK_MAX = 500;

/** True for an https link on one of `domains` or their subdomains, in a form every URL parser reads the same way. */
export function isAllowedLink(url: string, domains: readonly string[]): boolean {
  if (url.length > LINK_MAX || [...url].some((ch) => ch < " " || ch === "\u007f")) return false;
  const host = linkHost(url);
  if (!host || host.startsWith(".") || host.endsWith(".") || host.includes("..")) return false;
  return domains.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

/** The host of an https link in the form `isAllowedLink` reads, in lower case; undefined for anything else. */
export function linkHost(url: string): string | undefined {
  return LINK.exec(url)?.[1]?.toLowerCase();
}

/** A real calendar day inside the range the contract allows. */
export function isContractDate(value: string): boolean {
  return isIsoDate(value) && value >= FIRST_DATE && value <= LAST_DATE;
}

export const entryId = v.pipe(v.string("type"), v.regex(ENTRY_ID, "id"));
export const contractDate = v.pipe(v.string("type"), v.check(isContractDate, "date"));
export const moduleCode = v.pipe(v.string("type"), v.check(isModuleCode, "module-code"));
export const semesterName = v.pipe(
  v.string("type"),
  v.check((value: string) => isSemesterName(value), "semester"),
);
export const sha256Hex = v.pipe(v.string("type"), v.regex(SHA256, "sha256"));

/** "HH:MM" → minutes after midnight. */
export const clock = v.pipe(
  v.string("type"),
  v.regex(CLOCK, "clock"),
  v.transform((value) => parseClock(value) ?? 0),
);

/** An ISO date or date-time ("geprueft", "erstellt") → its calendar day. */
export const checkedDate = v.pipe(
  v.string("type"),
  v.regex(ISO_TIME, "iso-time"),
  v.check((value) => isContractDate(value.slice(0, 10)), "date"),
  v.transform((value): IsoDate => value.slice(0, 10)),
);

/** A required single-line text (titles): cleaned, then 1…max characters, else the entry is dropped. */
export function requiredLine(max: number) {
  return v.pipe(v.string("type"), v.transform(cleanLine), v.minLength(1, "empty"), v.maxLength(max, "too-long"));
}

/** An optional single-line text: cleaned and cut to `max` characters; empty after cleaning counts as absent. */
export function optionalLine(max: number) {
  return v.optional(
    v.pipe(
      v.string("type"),
      v.transform((value) => {
        const line = cleanLine(value);
        return line ? truncate(line, max) : undefined;
      }),
    ),
  );
}

/** A source link (`quelle_url`) on the allowed domains. A link that fails the check drops the entry: a wrong link is never shown. */
export const sourceLink = v.pipe(
  v.string("type"),
  v.check((value: string) => isAllowedLink(value, SOURCE_LINK_DOMAINS), "link"),
);

/** `gruppe`: the id of a group in `quellen.json`. A value that isn't an id is ignored; the entry stays. */
export const groupRef = v.pipe(
  v.optional(v.unknown()),
  v.transform((value) => (typeof value === "string" && ENTRY_ID.test(value) ? value : undefined)),
);

/**
 * `fachbereich` in `quellen.json`: optional lowercase id matching `ENTRY_ID` (including `"alle"` for university-wide).
 * Present invalid values reject the entry rather than coercing it to university-wide.
 */
export const sourceDepartmentRef = v.optional(v.pipe(v.string("type"), v.regex(ENTRY_ID, "department")));

/**
 * `fachbereich` in `semester.json`: optional lowercase department id matching `ENTRY_ID`, excluding `"alle"`.
 * Present invalid values reject the entry rather than coercing it to legacy `"wiwi"`.
 */
export const departmentRef = v.optional(
  v.pipe(
    v.string("type"),
    v.regex(ENTRY_ID, "department"),
    v.check((value: string) => value !== "alle", "department"),
  ),
);

export const V1_TOPICS = [
  "pflicht",
  "kurse",
  "karriere",
  "stipendien-ausland",
  "initiativen",
  "freizeit",
  "engagement",
  "studien",
] as const;
export type V1Topic = (typeof V1_TOPICS)[number];

/** `thema`: an unknown value is ignored; the entry stays and is never hidden by topic. */
export const topic = v.pipe(
  v.optional(v.unknown()),
  v.transform((value) => V1_TOPICS.find((known) => known === value)),
);

/** `true` counts; any other value, or none, is false (never a reason to drop an entry). */
export const flag = v.pipe(
  v.optional(v.unknown(), false),
  v.transform((value) => value === true),
);

/** A date range `{ von, bis }` with `bis ≥ von`, at most `maxDays` apart. */
export function dateRange(maxDays: number) {
  return v.pipe(
    v.object({ von: contractDate, bis: contractDate }, "type"),
    v.check((range) => range.bis >= range.von, "range-order"),
    v.check((range) => daysBetween(range.von, range.bis) <= maxDays, "range-too-long"),
    v.transform((range) => ({ from: range.von, until: range.bis })),
  );
}
