/**
 * `literatur.json` v1: per module and semester the works the course names, with role, links and what to read per session or
 * chapter. As the contract says, an invalid work, link or reading row drops the whole module, and unknown fields are ignored.
 * Links go only to the contract's hosts and carry no session or key; a link to one of the module's documents (`unterlage`)
 * keeps its text only, since the app names documents as ILIAS does. The slide references (`beleg`) are not read.
 */
import * as v from "valibot";
import { isAllowedLink, moduleCode, optionalLine, requiredLine, semesterName } from "../fields";
import { parseListFile, type ListParse } from "../listFile";

const LINK_DOMAINS: readonly string[] = [
  "uni-tuebingen.de",
  "ibs-bw.de",
  "doi.org",
  "core-econ.org",
  "springer.com",
  "pearson.de",
  "proquest.com",
];
const SECRET_PARAM = /[?&](?:token|sid|session|sessionid|jsessionid|phpsessid|ticket|key|auth|signature)=/i;
const WORK_ID = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
/** A K10plus record number (PPN): 7–13 characters, digits with an `X` check digit allowed at the end. */
const PPN = /^\d{6,12}[\dX]$/;

const link = v.union(
  [
    v.object({
      text: requiredLine(40),
      url: v.pipe(
        v.string("type"),
        v.check((url: string) => isAllowedLink(url, LINK_DOMAINS) && !SECRET_PARAM.test(url), "link"),
      ),
    }),
    v.object({ text: requiredLine(40), unterlage: v.looseObject({}) }),
  ],
  "link",
);

const work = v.object(
  {
    id: v.pipe(v.string("type"), v.regex(WORK_ID, "id")),
    rolle: requiredLine(40),
    angabe: requiredLine(300),
    abschnitt: v.optional(v.picklist(["haupt", "weitere"], "section")),
    spalte: optionalLine(20),
    hinweis: optionalLine(200),
    katalog: v.optional(v.pipe(v.string("type"), v.regex(PPN, "catalogue"))),
    suche: optionalLine(120),
    links: v.optional(v.pipe(v.array(link, "links"), v.maxLength(4, "links")), []),
  },
  "work",
);

const reading = v.object(
  {
    zu: requiredLine(120),
    stellen: v.pipe(
      v.record(v.string(), requiredLine(80), "places"),
      v.check((places) => Object.keys(places).length > 0, "places"),
    ),
  },
  "reading",
);

export const v1LiteratureSchema = v.pipe(
  v.object(
    {
      code: moduleCode,
      semester: semesterName,
      quelle: requiredLine(200),
      hinweis: optionalLine(300),
      kopf: optionalLine(20),
      werke: v.pipe(v.array(work, "works"), v.minLength(1, "works"), v.maxLength(15, "works")),
      lesen: v.optional(v.pipe(v.array(reading, "reading"), v.maxLength(40, "reading")), []),
    },
    "not-object",
  ),
  // Work ids are unique, and a reading row names only works that have a column.
  v.check((entry) => new Set(entry.werke.map((w) => w.id)).size === entry.werke.length, "duplicate-work"),
  v.check((entry) => {
    const columns = new Set(entry.werke.filter((w) => w.spalte).map((w) => w.id));
    return entry.lesen.every((row) => Object.keys(row.stellen).every((id) => columns.has(id)));
  }, "places"),
);

export type V1Literature = v.InferOutput<typeof v1LiteratureSchema>;

export function parseLiteratureFile(json: unknown): ListParse<V1Literature> {
  return parseListFile(json, {
    key: "module",
    maxEntries: 60,
    entry: v1LiteratureSchema,
    idOf: (entry) =>
      typeof entry.code === "string" && typeof entry.semester === "string"
        ? `${entry.code}|${entry.semester}`
        : undefined,
  });
}
