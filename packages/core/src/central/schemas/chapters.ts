/**
 * `kapitel.json` v1: one chapter list per module and semester, the first one for a module and semester owns it. One invalid
 * chapter or sub-chapter drops its whole module, never half a list in the plan; unknown fields are ignored. `adaptV1/chapters.ts`
 * turns a module into a `ChapterList`.
 */
import * as v from "valibot";
import { contractDate, flag, isAllowedLink, moduleCode, optionalLine, requiredLine, semesterName } from "../fields";
import { parseListFile, type ListParse } from "../listFile";

/** Hosts (with subdomains) of a freely available textbook chapter. */
const TEXTBOOK_DOMAINS: readonly string[] = ["uni-tuebingen.de", "core-econ.org"];
const NUMBER = /^[0-9A-Z][0-9A-Za-z.]{0,7}$/;
const FORBIDDEN_IN_TITLE = /[[\]<>{}|\\]/;

const integer = (min: number, max: number) =>
  v.pipe(v.number("type"), v.integer("integer"), v.minValue(min, "range"), v.maxValue(max, "range"));
const number = v.pipe(v.string("type"), v.regex(NUMBER, "number"));
const title = v.pipe(
  requiredLine(140),
  v.check((text: string) => !FORBIDDEN_IN_TITLE.test(text), "title-chars"),
);
const numbersUnique = (entries: readonly { nr: string }[]) =>
  new Set(entries.map((entry) => entry.nr)).size === entries.length;

const part = v.object({ nr: number, titel: title }, "not-object");

const chapter = v.object(
  {
    nr: number,
    titel: title,
    seiten: v.optional(integer(1, 2000)),
    folien: v.optional(integer(0, 99)),
    url: v.optional(
      v.pipe(
        v.string("type"),
        v.check((value: string) => isAllowedLink(value, TEXTBOOK_DOMAINS), "link"),
      ),
    ),
    vorlesung: v.optional(contractDate),
    zwischentest: v.optional(contractDate),
    in_altklausuren: v.optional(integer(0, 99)),
    teile: v.optional(
      v.pipe(
        v.array(part, "type"),
        v.maxLength(40, "too-many"),
        v.check((entries) => numbersUnique(entries), "duplicate-number"),
      ),
    ),
  },
  "not-object",
);

export const v1ChapterListSchema = v.pipe(
  v.object(
    {
      code: moduleCode,
      semester: semesterName,
      quelle: optionalLine(120),
      vorlaeufig: flag,
      altklausuren: v.optional(integer(1, 99)),
      kapitel: v.pipe(
        v.array(chapter, "type"),
        v.minLength(1, "empty"),
        v.maxLength(40, "too-many"),
        v.check((entries) => numbersUnique(entries), "duplicate-number"),
      ),
    },
    "not-object",
  ),
  // A chapter can't have come up in more past exams than the module counted.
  v.check(
    (list) =>
      list.kapitel.every(
        (c) =>
          c.in_altklausuren === undefined ||
          (list.altklausuren !== undefined && c.in_altklausuren <= list.altklausuren),
      ),
    "past-exams",
  ),
);

export type V1ChapterList = v.InferOutput<typeof v1ChapterListSchema>;

export function parseChaptersFile(json: unknown): ListParse<V1ChapterList> {
  return parseListFile(json, {
    key: "module",
    maxEntries: 60,
    entry: v1ChapterListSchema,
    idOf: (entry) =>
      typeof entry.code === "string" && typeof entry.semester === "string"
        ? `${entry.code} ${entry.semester}`
        : undefined,
  });
}
