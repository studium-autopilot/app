/**
 * A student's track in a programme catalog, which modules it makes compulsory, which block (and area) each module counts in, and
 * where a module sits in the plan. Every other rule (ECTS, areas, grade) builds on `assignment`.
 */
import type { ModuleCode } from "../../moduleCode";
import { chosenTrack, forTrack } from "../catalog/lookup";
import type { ModuleState } from "../plan/status";
import type { SemesterName } from "../semester/semesterName";
import type { StudyTimeline } from "../semester/studySemesters";
import type {
  AreaId,
  Block,
  BlockId,
  ModuleFacts,
  OrientationKind,
  OrientationRule,
  ProgrammeCatalog,
  TrackChoice,
  TrackRules,
} from "./types";

/** What an Orientierungsprüfung rule is: `orientationExam` unless the catalog says otherwise. */
export function orientationKind(rule: OrientationRule): OrientationKind {
  return rule.kind ?? "orientationExam";
}

/**
 * The Orientierungsprüfung rule a module counts for: in a degree made of parts its part's own, whose kind may differ from the
 * other parts', else the track's, or the later exam with a deadline of its own (`furtherDeadlines`). None for a `firstProof`: any
 * one of its modules meets it, so it marks none of them.
 */
export function orientationRuleOf(rules: TrackRules, code: ModuleCode): OrientationRule | undefined {
  const own = rules.parts?.find((part) => part.orientation?.modules.includes(code))?.orientation;
  const track = [...(rules.orientation ? [rules.orientation] : []), ...(rules.furtherDeadlines ?? [])];
  return own ?? track.find((rule) => rule.kind !== "firstProof" && rule.modules.includes(code));
}

/** The rules of the student's track, or of `undecidedTrack` while the choice is open. */
export function trackRules(catalog: ProgrammeCatalog, choice: TrackChoice): TrackRules {
  return forTrack(catalog.rules, chosenTrack(catalog, choice) ?? catalog.undecidedTrack);
}

/**
 * In the plan: any status other than `open`, plus what the regulations require in the student's track (with the choice open:
 * in every track). Never additional modules or courses outside the regulations.
 */
export function inPlan(
  catalog: ProgrammeCatalog,
  module: ModuleFacts,
  state: ModuleState | undefined,
  choice: TrackChoice,
): boolean {
  if (!module.countsTowardDegree || state?.additional) return false;
  if (state && state.status !== "open") return true;
  const chosen = chosenTrack(catalog, choice);
  const tracks = chosen === null ? catalog.tracks.map((t) => t.id) : [chosen];
  return tracks.every((track) => fixedBlock(forTrack(catalog.rules, track), module.code) !== undefined);
}

/** Where a module counts. `area` is null for a module of an areas block that can't count in the area it was put in. */
export interface Assignment {
  block: Block;
  area?: AreaId | null;
}

/** Areas a module can count in: its own, then those taking any module (Elective Studies). */
export function areaOptions(catalog: ProgrammeCatalog, module: ModuleFacts): AreaId[] {
  return [...new Set([...module.areas, ...catalog.areas.filter((area) => area.anyModule).map((area) => area.id)])];
}

/** The block a module is fixed to: a compulsory list, or the module standing for an `own` pool (SQ100). */
function fixedBlock(rules: TrackRules, code: ModuleCode): Block | undefined {
  return rules.blocks.find(
    ({ pool }) =>
      (pool.kind === "modules" && pool.codes.includes(code)) || (pool.kind === "own" && pool.module === code),
  );
}

/**
 * Every place a module that isn't fixed can count, in block order: a choose list that has it, the areas block in each of its
 * area options, and a free elective (`any`). The first is where it counts until the student puts it elsewhere.
 */
function places(catalog: ProgrammeCatalog, rules: TrackRules, module: ModuleFacts): Assignment[] {
  if (!module.countsTowardDegree || fixedBlock(rules, module.code)) return [];
  return rules.blocks.flatMap((block): Assignment[] => {
    const { pool } = block;
    if (pool.kind === "choose") return pool.codes.includes(module.code) ? [{ block }] : [];
    if (pool.kind === "areas") return areaOptions(catalog, module).map((area) => ({ block, area }));
    return pool.kind === "any" ? [{ block }] : [];
  });
}

/**
 * The block (and area) a planned module counts in. A compulsory module and an `own` pool's stand-in are fixed. Any other counts
 * where the student put it (`countsIn`, a block or an area id) if that block takes it, else in the first place that takes it.
 * An area it may not count in leaves it in the areas block without an area, as does a module nothing else takes.
 */
export function assignment(
  catalog: ProgrammeCatalog,
  module: ModuleFacts,
  state: ModuleState | undefined,
  choice: TrackChoice,
): Assignment | null {
  if (!inPlan(catalog, module, state, choice)) return null;
  const rules = trackRules(catalog, choice);
  const fixed = fixedBlock(rules, module.code);
  if (fixed) return { block: fixed };
  const options = places(catalog, rules, module);
  const areas = rules.blocks.find((block) => block.pool.kind === "areas");
  const chosen = state?.countsIn;
  const inBlock = options.find((option) => option.block.id === chosen);
  if (inBlock) return inBlock;
  if (areas && chosen !== undefined && catalog.areas.some((area) => area.id === chosen)) {
    return options.find((option) => option.area === chosen) ?? { block: areas, area: null };
  }
  return options[0] ?? (areas ? { block: areas, area: null } : null);
}

export interface CountsInChoice {
  /** Where the module counts while the student hasn't put it anywhere. */
  default: BlockId | AreaId;
  /** Block ids, and area ids inside the areas block, with their names from the catalog, in block order. */
  options: readonly { id: BlockId | AreaId; name: string }[];
}

/** "Zählt in": where the student can put a module in their track; null with fewer than two places (a compulsory module). */
export function countsInChoice(
  catalog: ProgrammeCatalog,
  module: ModuleFacts,
  choice: TrackChoice,
): CountsInChoice | null {
  const options = places(catalog, trackRules(catalog, choice), module).map(({ block, area }) => {
    if (area === undefined || area === null) return { id: block.id, name: block.name };
    return { id: area, name: catalog.areas.find((a) => a.id === area)?.name ?? area };
  });
  const [first, second] = options;
  return first && second ? { default: first.id, options } : null;
}

/** Whether a block of the student's track takes the module as its state has it; with the choice open, of any track (a thesis). */
export function isTaken(
  catalog: ProgrammeCatalog,
  module: ModuleFacts,
  state: ModuleState | undefined,
  choice: TrackChoice,
): boolean {
  const chosen = chosenTrack(catalog, choice);
  const tracks = chosen === null ? catalog.tracks.map((t) => t.id) : [chosen];
  return tracks.some((track) => assignment(catalog, module, state, track) !== null);
}

/** A degree-counting module the track doesn't require (compulsory lists and SQ100 always count). */
export function isOptionalModule(catalog: ProgrammeCatalog, module: ModuleFacts, choice: TrackChoice): boolean {
  return module.countsTowardDegree && !inPlan(catalog, module, undefined, choice);
}

/** A Zusatzleistung can only be a module the track doesn't require, and only where the ordinance allows them. */
export function mayBeAdditional(catalog: ProgrammeCatalog, module: ModuleFacts, choice: TrackChoice): boolean {
  return trackRules(catalog, choice).additionalMaxEcts !== 0 && isOptionalModule(catalog, module, choice);
}

const planEntriesOf = (rules: TrackRules, code: ModuleCode) =>
  rules.modelPlan.flatMap((entry) => (entry.kind === "module" && entry.code === code ? [entry] : []));

/** Study semester of a module in the model plan of the student's track (the earliest, as SQ100 spans two), else null. */
function modelPlanSemester(rules: TrackRules, code: ModuleCode): number | null {
  const semesters = planEntriesOf(rules, code).map((entry) => entry.studySemester);
  return semesters.length ? Math.min(...semesters) : null;
}

export interface Placement {
  semester: SemesterName;
  /** `own`: the student scheduled it; `modelPlan`: the track's model plan (or the module's recommended semester). */
  source: "own" | "modelPlan";
}

/**
 * The student's own semester wins. A module of the areas has no default semester unless the track's model plan names it (a
 * Master's plan suggests two specialization modules). Otherwise the model plan of the track places it; a module outside that
 * plan only once the student plans it, in its recommended semester. With the choice open there is no model plan, so the
 * recommended semester applies.
 */
export function placement(
  catalog: ProgrammeCatalog,
  timeline: StudyTimeline,
  module: ModuleFacts,
  state: ModuleState | undefined,
  choice: TrackChoice,
): Placement | null {
  if (state?.plannedSemester) return { semester: state.plannedSemester, source: "own" };
  const chosen = state !== undefined && state.status !== "open";
  const track = chosenTrack(catalog, choice);
  const rules = trackRules(catalog, choice);
  const listed =
    rules.blocks.some(({ pool }) => pool.kind === "choose" && pool.codes.includes(module.code)) ||
    fixedBlock(rules, module.code);
  const planned = track === null ? null : modelPlanSemester(rules, module.code);
  if ((module.areas.length > 0 && !listed && planned === null) || (!module.countsTowardDegree && !chosen)) return null;
  // A module no track takes, such as one the other subject rules out (`besideSubject`), is none to suggest.
  const taken = (own: TrackRules) => fixedBlock(own, module.code) ?? places(catalog, own, module)[0];
  if (track === null && !chosen && !Object.values(catalog.rules).some(taken)) return null;
  const studySemester =
    track === null ? module.recommendedSemester : (planned ?? (chosen ? module.recommendedSemester : null));
  if (studySemester === null || studySemester < 1) return null;
  const entry = timeline.semesters.find((s) => s.studySemester === studySemester);
  return entry ? { semester: entry.semester.name, source: "modelPlan" } : null;
}

/** The plan's semesters of a Leistung that runs over several before it is complete (entries of 0); none for any other module. */
export function semestersRunning(rules: TrackRules, module: ModuleFacts): number[] {
  const entries = planEntriesOf(rules, module.code);
  return module.ects > 0 && entries.some((entry) => entry.ects === 0)
    ? entries.map((entry) => entry.studySemester)
    : [];
}

/**
 * Every semester a module is worked on in: its `placement`, and where the plan has a Leistung run over several semesters before it is
 * complete (entries of 0), all of them, unless the student scheduled it themselves.
 */
export function placedSemesters(
  catalog: ProgrammeCatalog,
  timeline: StudyTimeline,
  module: ModuleFacts,
  state: ModuleState | undefined,
  choice: TrackChoice,
): SemesterName[] {
  const first = placement(catalog, timeline, module, state, choice);
  if (!first) return [];
  const running = first.source === "modelPlan" ? semestersRunning(trackRules(catalog, choice), module) : [];
  if (running.length === 0) return [first.semester];
  return timeline.semesters
    .filter((s) => s.studySemester !== null && running.includes(s.studySemester))
    .map((s) => s.semester.name);
}
