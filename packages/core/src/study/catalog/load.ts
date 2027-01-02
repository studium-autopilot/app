/**
 * Validates a programme catalog (bundled JSON or a later download) and checks its cross references (`catalogIssues`), so the
 * rules never meet a module code, area or block that doesn't exist.
 */
import * as v from "valibot";
import { isModuleCode } from "../../moduleCode";
import { catalogIssues } from "../rules/check";
import { AMOUNT_UNITS, FACULTIES, ORIENTATION_KINDS, PART_ROLES, type ProgrammeCatalog } from "../rules/types";
import { FRAME_IDS } from "./frames/index";

const term = v.picklist(["winter", "summer"]);
const code = v.pipe(v.string(), v.check(isModuleCode, "not a module code"));
const count = v.pipe(v.number(), v.integer(), v.minValue(0));
const ects = v.pipe(v.number(), v.minValue(0));
const range = v.object({ min: ects, max: ects });
// Keyed by the catalog's own ids; `catalogIssues` checks that tracks and areas exist.
const byId = <T extends v.GenericSchema>(schema: T) => v.record(v.string(), schema);

const ModuleSchema = v.object({
  code,
  title: v.string(),
  titleEn: v.string(),
  short: v.exactOptional(v.string()),
  ects,
  graded: v.boolean(),
  areas: v.array(v.string()),
  recommendedSemester: count,
  offered: v.array(term),
  languages: v.array(v.picklist(["de", "en"])),
  assessment: v.string(),
  countsTowardDegree: v.boolean(),
  courses: v.exactOptional(v.pipe(v.array(v.string()), v.minLength(1))),
});

const FocusSchema = v.object({
  module: code,
  exam: code,
  fromStudySemester: count,
  minSws: count,
  areas: v.array(
    v.object({
      id: v.string(),
      name: v.string(),
      written: v.picklist(["exam", "paper", "either"]),
      paperUntil: v.exactOptional(v.pipe(v.string(), v.isoDate())),
      minChoice: v.exactOptional(count),
      page: v.pipe(v.string(), v.url()),
      courses: v.array(
        v.object({
          code: v.exactOptional(code),
          title: v.exactOptional(v.string()),
          duty: v.picklist(["compulsory", "elective", "choice"]),
          sws: v.string(),
          terms: v.pipe(v.array(term), v.minLength(1)),
          asOffered: v.exactOptional(v.boolean()),
          fromStudySemester: v.exactOptional(count),
          note: v.exactOptional(v.string()),
        }),
      ),
    }),
  ),
});

const key = v.pipe(v.string(), v.regex(/^[a-z][a-z0-9-]*$/));

const PoolSchema = v.variant("kind", [
  v.object({ kind: v.literal("modules"), codes: v.array(code) }),
  v.object({ kind: v.literal("choose"), codes: v.array(code), count: v.exactOptional(count) }),
  v.object({
    kind: v.literal("areas"),
    count: v.object({ min: count, max: count }),
    perArea: range,
    ranges: v.exactOptional(byId(range)),
    minByTag: v.exactOptional(byId(count)),
    required: v.exactOptional(v.array(v.string())),
  }),
  v.object({ kind: v.literal("own"), module: v.exactOptional(code) }),
  v.object({ kind: v.literal("any") }),
]);

const BlockSchema = v.object({ id: v.string(), name: v.string(), ects: range, pool: PoolSchema });

const PlanEntrySchema = v.variant("kind", [
  v.object({ kind: v.literal("module"), studySemester: count, ects, code }),
  v.object({ kind: v.literal("block"), studySemester: count, ects, blocks: v.array(v.string()) }),
]);

const OrientationSchema = v.object({
  kind: v.exactOptional(v.picklist(ORIENTATION_KINDS)),
  modules: v.array(code),
  requiredEcts: ects,
  deadlineStudySemester: count,
  dueStudySemester: v.exactOptional(count),
  repeatWithinSemesters: v.exactOptional(count),
  groups: v.exactOptional(v.array(v.object({ modules: v.array(code), requiredEcts: ects }))),
});

const TrackRulesSchema = v.object({
  totalEcts: ects,
  regularStudySemesters: count,
  maxStudySemesters: v.nullable(count),
  additionalMaxEcts: v.nullable(ects),
  blocks: v.array(
    v.object({
      ...BlockSchema.entries,
      beside: v.exactOptional(
        v.array(v.object({ subjects: v.exactOptional(v.array(key)), blocks: v.array(BlockSchema) })),
      ),
    }),
  ),
  sums: v.array(v.object({ blocks: v.array(v.string()), min: ects, max: ects })),
  grade: v.object({
    groups: v.array(v.object({ blocks: v.array(v.string()), weight: v.number() })),
    weighting: v.exactOptional(v.picklist(["share", "factor"])),
  }),
  orientation: v.exactOptional(OrientationSchema),
  furtherDeadlines: v.exactOptional(v.array(OrientationSchema)),
  thesis: v.exactOptional(code),
  modelPlan: v.array(PlanEntrySchema),
  milestones: v.exactOptional(v.array(v.object({ kind: v.literal("studyAbroad"), studySemester: count }))),
});

const SourceSchema = v.object({
  doc: v.string(),
  ref: v.exactOptional(v.string()),
  page: v.exactOptional(v.string()),
  kind: v.picklist(["ordinance", "office", "modelPlan", "handbook", "website"]),
  url: v.exactOptional(v.string()),
});

const PartSchema = v.object({
  frame: v.picklist(FRAME_IDS),
  role: v.picklist(PART_ROLES),
  subject: key,
  name: v.pipe(v.string(), v.minLength(1)),
  excludes: v.exactOptional(v.array(key)),
  sources: v.exactOptional(v.pipe(v.array(SourceSchema), v.minLength(1))),
});

const CatalogSchema = v.object({
  id: v.string(),
  programme: v.string(),
  university: v.string(),
  department: v.nullable(key),
  faculty: v.nullable(v.picklist(FACULTIES)),
  unit: v.exactOptional(v.picklist(AMOUNT_UNITS)),
  // Letters, then letters or digits: an older PO's prefix carries its year (SOZ18-).
  codePrefix: v.exactOptional(v.pipe(v.string(), v.regex(/^[A-Za-z][A-Za-z0-9]*-$/))),
  coursesByTitle: v.exactOptional(v.boolean()),
  focus: v.exactOptional(FocusSchema),
  part: v.exactOptional(PartSchema),
  sources: v.array(v.object({ id: v.string(), title: v.string(), url: v.string() })),
  modules: v.array(ModuleSchema),
  areas: v.array(
    v.object({ id: v.string(), name: v.string(), tags: v.array(v.string()), anyModule: v.exactOptional(v.boolean()) }),
  ),
  tracks: v.array(v.object({ id: v.string(), name: v.string(), start: v.exactOptional(term) })),
  undecidedTrack: v.string(),
  trackChoiceStudySemester: v.exactOptional(count),
  rules: byId(TrackRulesSchema),
  grades: v.union([
    v.object({
      kind: v.exactOptional(v.literal("grade")),
      steps: v.array(v.number()),
      passedUpTo: v.number(),
      decimals: count,
    }),
    v.object({
      kind: v.literal("points"),
      max: v.number(),
      passedFrom: v.number(),
      decimals: count,
      toGrade: v.array(v.object({ from: v.number(), grade: v.number() })),
    }),
  ]),
  gaps: v.exactOptional(v.array(v.object({ id: v.string(), modules: v.array(code), note: v.string() })), []),
  unchecked: v.exactOptional(v.array(v.object({ note: v.string(), source: v.string() })), []),
});

export type CatalogResult = { kind: "ok"; catalog: ProgrammeCatalog } | { kind: "invalid"; issues: readonly string[] };

export function parseCatalog(raw: unknown): CatalogResult {
  const result = v.safeParse(CatalogSchema, raw);
  if (!result.success) {
    return {
      kind: "invalid",
      issues: result.issues.map((issue) => `${v.getDotPath(issue) ?? "catalog"}: ${issue.message}`),
    };
  }
  const { part, ...rest } = result.output;
  const catalog: ProgrammeCatalog = { ...rest, ...(part ? { part: { ...part, sources: part.sources ?? [] } } : {}) };
  const issues = catalogIssues(catalog);
  return issues.length ? { kind: "invalid", issues } : { kind: "ok", catalog };
}
