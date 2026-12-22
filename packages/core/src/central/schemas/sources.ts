/**
 * `quellen.json` v1: the groups a student can follow, with the channels the university sync reads for each and whether that
 * works, and the group's websites. Keys stay as the contract names them; `adaptV1/sources.ts` turns a group into a `SourceGroup`.
 * A channel or website the app doesn't know or can't open is skipped and the group stays; a group without a known kind is dropped.
 */
import * as v from "valibot";
import { contractDate, entryId, isAllowedLink, requiredLine, sourceDepartmentRef } from "../fields";
import { parseListFile, type ListParse } from "../listFile";

export const V1_CHANNEL_KINDS = ["web", "instagram", "newsletter", "rundmail"] as const;
export const V1_CHANNEL_STATUSES = ["geprueft", "bald", "gestoert"] as const;
export const V1_SOURCE_GROUP_KINDS = ["fachbereich", "fachschaft", "initiative", "uni", "stiftung"] as const;

/**
 * Hosts (with subdomains) a group's website may be on: the university, and each group's own site, checked by hand on 20.11.2026
 * (`FORMAT.md` lists the same). A group on a new host needs it here and in the export: never a host where anyone can make pages
 * (only the one blog's own subdomain of wordpress.com).
 */
export const GROUP_LINK_DOMAINS: readonly string[] = [
  "uni-tuebingen.de",
  "ffwtuebingen.de",
  "inone-consult.de",
  "bfs-society.de",
  "ibwlopment.com",
  "exceed-ev.org",
  "dialog-ev.org",
  "rethinkingtue.wordpress.com",
  "wiwi-netzwerk.com",
  "studienstiftung.de",
  "sdw.org",
  "deutschlandstipendium.de",
];

/** At most this many websites per group; more are left out. */
const MAX_WEBSITES = 5;

const channel = v.object(
  {
    art: v.picklist(V1_CHANNEL_KINDS, "channel"),
    status: v.picklist(V1_CHANNEL_STATUSES, "status"),
    zuletzt: v.optional(contractDate),
  },
  "channel",
);

export type V1Channel = v.InferOutput<typeof channel>;

/** Known channels, each kind once (the first wins); anything else is left out. */
const channels = v.pipe(
  v.array(v.unknown(), "channels"),
  v.transform((items): V1Channel[] => {
    const known: V1Channel[] = [];
    for (const item of items) {
      const parsed = v.safeParse(channel, item);
      if (parsed.success && !known.some((c) => c.art === parsed.output.art)) known.push(parsed.output);
    }
    return known;
  }),
);

const website = v.object({
  url: v.pipe(
    v.string(),
    v.check((url: string) => isAllowedLink(url, GROUP_LINK_DOMAINS)),
  ),
  titel: requiredLine(60),
});

export type V1Website = v.InferOutput<typeof website>;

/** `webseiten`: the valid ones, each address once (the first wins), at most `MAX_WEBSITES`; anything else, or no list, is none. */
const websites = v.pipe(
  v.optional(v.unknown(), () => []),
  v.transform((value): V1Website[] => {
    const valid: V1Website[] = [];
    for (const item of Array.isArray(value) ? value : []) {
      const parsed = v.safeParse(website, item);
      if (parsed.success && !valid.some((w) => w.url === parsed.output.url) && valid.length < MAX_WEBSITES)
        valid.push(parsed.output);
    }
    return valid;
  }),
);

export const v1SourceGroupSchema = v.object(
  {
    id: entryId,
    name: requiredLine(60),
    art: v.picklist(V1_SOURCE_GROUP_KINDS, "kind"),
    fachbereich: sourceDepartmentRef,
    kanaele: channels,
    webseiten: websites,
  },
  "not-object",
);

export type V1SourceGroup = v.InferOutput<typeof v1SourceGroupSchema>;

export function parseSourcesFile(json: unknown): ListParse<V1SourceGroup> {
  return parseListFile(json, { key: "gruppen", maxEntries: 500, entry: v1SourceGroupSchema });
}
