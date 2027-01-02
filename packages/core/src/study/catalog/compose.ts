/**
 * One catalog from the parts of a degree, so every view that reads a catalog keeps
 * working. Modules once per code (a code is one module in every catalog), in the first part that lists them. Every part but the
 * first prefixes its block and source ids with its id, so the stored "Zählt in" of a student who had only the first part keeps
 * matching. Per composed track: the parts' blocks, sums and model plans together, their ECTS summed, the strictest last
 * semester, the grade as the frame weighs the parts (`GradePart`), each part's Orientierungsprüfung, and the thesis of the part
 * that carries it. A part's `any` pool takes only that part's modules. The degree grades on the first part's scale; a part on
 * another (a Nebenfach in Punkten) keeps its own for its modules and its Fachnote, and the degree then has no Gesamtnote.
 */
import type { ModuleCode } from "../../moduleCode";
import type {
  Block,
  BlockId,
  GradePart,
  GradeScale,
  ModelPlanEntry,
  OrientationRule,
  PartRole,
  Pool,
  ProgrammeCatalog,
  TrackPart,
  TrackRules,
} from "../rules/types";
import { besideSubject } from "./beside";
import { composedTracks, type ComposedTrack } from "./composeTracks";
import type { Frame } from "./frames/types";
import { forTrack } from "./lookup";
import { orientationKind } from "../rules/track";

/** The id of a composed catalog: the frame and the parts' ids, never a catalog's own id. */
export function composedId(frame: string, parts: readonly string[]): string {
  return `${frame}:${parts.join("+")}`;
}

const prefixOf = (parts: readonly ProgrammeCatalog[], index: number) => (index === 0 ? "" : `${parts[index]?.id}:`);

/** A part's scale where it isn't the degree's, the first part's (`GradeScale` `kind`). */
const ownScale = (parts: readonly ProgrammeCatalog[], index: number): GradeScale | undefined => {
  const scale = parts[index]?.grades;
  return scale && (scale.kind ?? "grade") !== (parts[0]?.grades.kind ?? "grade") ? scale : undefined;
};

function pool(part: ProgrammeCatalog, rules: TrackRules, given: Pool): Pool {
  if (given.kind !== "any") return given;
  const fixed = new Set(
    rules.blocks.flatMap(({ pool: p }) =>
      p.kind === "modules" ? p.codes : p.kind === "own" && p.module ? [p.module] : [],
    ),
  );
  return {
    kind: "choose",
    codes: part.modules.filter((m) => m.countsTowardDegree && !fixed.has(m.code)).map((m) => m.code),
  };
}

/** The block of a track that holds its thesis module. */
const thesisBlock = (rules: TrackRules): Block | undefined =>
  rules.thesis === undefined
    ? undefined
    : rules.blocks.find(
        ({ pool: p }) => (p.kind === "modules" || p.kind === "choose") && p.codes.includes(rules.thesis as ModuleCode),
      );

/**
 * The parts' Orientierungsprüfungen as one rule: all modules and ECTS, the earliest deadline, each part's groups (a part without
 * groups one of its own); an Orientierungsprüfung only where every part's is one, else module deadlines (the neutral reading).
 */
function orientation(rules: readonly (OrientationRule | undefined)[]): OrientationRule | undefined {
  const own = rules.filter((rule): rule is OrientationRule => rule !== undefined);
  if (own.length <= 1) return own[0];
  const exams = own.every((rule) => orientationKind(rule) === "orientationExam");
  return {
    ...(exams ? {} : { kind: "moduleDeadline" as const }),
    modules: [...new Set(own.flatMap((rule) => rule.modules))],
    requiredEcts: own.reduce((total, rule) => total + rule.requiredEcts, 0),
    deadlineStudySemester: Math.min(...own.map((rule) => rule.deadlineStudySemester)),
    groups: own.flatMap((rule) => rule.groups ?? [{ modules: rule.modules, requiredEcts: rule.requiredEcts }]),
  };
}

const sumOrNull = (values: readonly (number | null)[]) =>
  values.some((v) => v === null) ? null : values.reduce<number>((t, v) => t + (v ?? 0), 0);

/** The composed block ids of one part that can hold `code`, falling back to all of that part's blocks. */
function partBlockIdsFor(partBlocks: readonly Block[], code: ModuleCode): BlockId[] {
  const matching = partBlocks
    .filter(({ pool: p }) =>
      p.kind === "modules" || p.kind === "choose" ? p.codes.includes(code) : p.kind === "own" && p.module === code,
    )
    .map((block) => block.id);
  return matching.length > 0 ? matching : partBlocks.map((block) => block.id);
}

function trackRules(frame: Frame, parts: readonly ProgrammeCatalog[], track: ComposedTrack): TrackRules {
  const own = parts.map((part, index) => forTrack(part.rules, track.tracks[index] as string));
  const groups: { blocks: BlockId[]; weight: number }[] = [];
  const gradeParts: GradePart[] = [];
  const trackParts: TrackPart[] = [];
  const blocks: Block[] = [];
  const partBlocks: Block[][] = [];
  const thesisWeight = frame.thesis.weight;
  const carrier = track.thesisPart === null ? undefined : own[track.thesisPart];
  const thesis = thesisWeight !== null && carrier ? thesisBlock(carrier) : undefined;
  own.forEach((rules, index) => {
    const part = parts[index] as ProgrammeCatalog;
    const prefix = prefixOf(parts, index);
    const ids = rules.blocks.map((block) => prefix + block.id);
    const resolved = rules.blocks.map((block) => ({
      ...block,
      id: prefix + block.id,
      pool: pool(part, rules, block.pool),
    }));
    blocks.push(...resolved);
    partBlocks.push(resolved);
    const first = groups.length;
    // Where the frame weighs the thesis on its own, its block leaves the part's Fachnote; an emptied group is omitted and
    // remaining share weights are re-normalized so the part's other groups keep their relative shares and sum to 1.
    const keptGroups = rules.grade.groups.flatMap((group) => {
      const kept = group.blocks.filter((id) => !(index === track.thesisPart && id === thesis?.id));
      return kept.length > 0 ? [{ blocks: kept.map((id) => prefix + id), weight: group.weight }] : [];
    });
    const dropped = keptGroups.length < rules.grade.groups.length;
    const keptSum = keptGroups.reduce((total, group) => total + group.weight, 0);
    const normalized =
      dropped && rules.grade.weighting !== "factor" && keptSum > 0
        ? keptGroups.map((group) => ({ ...group, weight: group.weight / keptSum }))
        : keptGroups;
    groups.push(...normalized);
    const role = part.part?.role as PartRole;
    const weight = frame.grade.weights[role];
    const scale = ownScale(parts, index);
    if (weight !== undefined && normalized.length > 0) {
      const unweighed =
        frame.grade.unweighed?.role === role
          ? (frame.grade.unweighed.ects.find((e) => e.partEcts === rules.totalEcts)?.ects ?? 0)
          : 0;
      gradeParts.push({
        part: index,
        groups: normalized.map((_, offset) => first + offset),
        weight: weight === "ects" ? rules.totalEcts - unweighed : weight,
        ...(rules.grade.weighting ? { weighting: rules.grade.weighting } : {}),
        decimals: part.grades.decimals,
        ...(scale ? { scale } : {}),
      });
    }
    trackParts.push({
      track: track.tracks[index] as string,
      blocks: ids,
      totalEcts: rules.totalEcts,
      ...(rules.orientation ? { orientation: rules.orientation } : {}),
    });
  });
  if (thesis && thesisWeight !== null && track.thesisPart !== null) {
    const holder = parts[track.thesisPart] as ProgrammeCatalog;
    groups.push({ blocks: [prefixOf(parts, track.thesisPart) + thesis.id], weight: 1 });
    gradeParts.push({
      part: "thesis",
      groups: [groups.length - 1],
      weight: thesisWeight,
      decimals: holder.grades.decimals,
    });
  }
  const last = own.flatMap((rules) => (rules.maxStudySemesters === null ? [] : [rules.maxStudySemesters]));
  const composedOrientation = orientation(own.map((rules) => rules.orientation));
  // Keep a module's model-plan entries only from the first part whose plan names it, preserving multi-semester spreads within that
  // part; replace duplicate entries in later parts with an open ECTS slot in that part's block so the plan still totals `totalEcts`.
  const plannedModules = new Set<ModuleCode>();
  const plan = own.flatMap((rules, index): ModelPlanEntry[] => {
    const prefix = prefixOf(parts, index);
    const ownBlocks = partBlocks[index] ?? [];
    const kept = rules.modelPlan.flatMap((entry): ModelPlanEntry[] => {
      if (entry.kind === "block") return [{ ...entry, blocks: entry.blocks.map((id) => prefix + id) }];
      if (!plannedModules.has(entry.code)) return [entry];
      const replacement = partBlockIdsFor(ownBlocks, entry.code);
      return replacement.length > 0
        ? [{ kind: "block", studySemester: entry.studySemester, ects: entry.ects, blocks: replacement }]
        : [];
    });
    for (const entry of kept) if (entry.kind === "module") plannedModules.add(entry.code);
    return kept;
  });
  const milestones = own.flatMap((rules) => rules.milestones ?? []);
  return {
    totalEcts: own.reduce((total, rules) => total + rules.totalEcts, 0),
    regularStudySemesters: Math.max(...own.map((rules) => rules.regularStudySemesters)),
    maxStudySemesters: last.length > 0 ? Math.min(...last) : null,
    additionalMaxEcts: frame.additional?.maxEcts ?? sumOrNull(own.map((rules) => rules.additionalMaxEcts)),
    blocks,
    sums: own.flatMap((rules, index) =>
      rules.sums.map((sum) => ({ ...sum, blocks: sum.blocks.map((id) => prefixOf(parts, index) + id) })),
    ),
    grade: { groups, parts: gradeParts },
    ...(composedOrientation ? { orientation: composedOrientation } : {}),
    ...(carrier?.thesis !== undefined ? { thesis: carrier.thesis } : {}),
    modelPlan: plan,
    ...(milestones.length > 0 ? { milestones } : {}),
    parts: trackParts,
  };
}

/** The modules a part's blocks name, in any track; without those of variants for another second subject (`Block.beside`). */
const namedBy = ({ rules }: ProgrammeCatalog): ReadonlySet<ModuleCode> =>
  new Set(
    Object.values(rules).flatMap(({ blocks }) =>
      blocks.flatMap(({ pool: p }) => (p.kind === "modules" || p.kind === "choose" ? p.codes : [])),
    ),
  );

/** The catalog of a degree from its parts' catalogs, in the frame's order; `missing`: the slots the app has no catalog for. */
export function composedCatalog(
  frame: Frame,
  given: readonly ProgrammeCatalog[],
  missing: readonly PartRole[],
): ProgrammeCatalog {
  const parts = given.map((own) =>
    besideSubject(own, given.find(({ id, part }) => id !== own.id && part?.role === own.part?.role)?.part?.subject),
  );
  const [head] = parts;
  if (!head) throw new Error("A degree needs a part");
  const modules = new Map<ModuleCode, ProgrammeCatalog["modules"][number]>();
  // The part each module counts in: the first that lists it, unless only a later one names it in its blocks (Physik lists
  // Elektronik for students of Mathematik; beside NwT it is NwT's).
  const named = parts.map(namedBy);
  const counted = parts.map((): ModuleCode[] => []);
  parts.forEach((part, index) => {
    for (const module of part.modules) {
      const { code } = module;
      if (modules.has(code) || (!named[index]?.has(code) && named.slice(index + 1).some((own) => own.has(code))))
        continue;
      counted[index]?.push(code);
      modules.set(code, module);
    }
  });
  const tracks = composedTracks(frame, parts, missing);
  const choice = parts.flatMap((part) =>
    part.trackChoiceStudySemester === undefined ? [] : [part.trackChoiceStudySemester],
  );
  return {
    id: composedId(
      frame.id,
      parts.map((part) => part.id),
    ),
    programme: parts.map((part) => part.programme).join(" + "),
    university: head.university,
    department: head.department,
    faculty: head.faculty,
    ...(head.codePrefix ? { codePrefix: head.codePrefix } : {}),
    composition: {
      frame: frame.id,
      parts: parts.map((part, index) => {
        const scale = ownScale(parts, index);
        const owned = counted[index] ?? [];
        return {
          id: part.id,
          role: part.part?.role as PartRole,
          name: part.part?.name ?? part.programme,
          department: part.department,
          ...(part.codePrefix ? { codePrefix: part.codePrefix } : {}),
          modules: owned,
          ...(scale ? { scale: { grades: scale, modules: owned } } : {}),
        };
      }),
      missing,
    },
    sources: parts.flatMap((part, index) =>
      part.sources.map((source) => ({ ...source, id: prefixOf(parts, index) + source.id })),
    ),
    modules: [...modules.values()],
    // `partIssues` allows areas only in a Hauptfach (index 0), never in later parts.
    areas: head.areas,
    tracks: tracks.map(({ id, name }) => ({ id, name })),
    undecidedTrack: (tracks[0] as ComposedTrack).id,
    ...(choice.length > 0 ? { trackChoiceStudySemester: Math.min(...choice) } : {}),
    rules: Object.fromEntries(tracks.map((track) => [track.id, trackRules(frame, parts, track)])),
    grades: { ...head.grades, decimals: frame.grade.decimals },
    gaps: [],
    unchecked: [],
  };
}
