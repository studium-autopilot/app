/**
 * One catalog from the parts of a degree (docs/study-model.md › Degrees made of parts), so every view that reads a catalog keeps
 * working. Modules once per code (a code is one module in every catalog), in the first part that lists them. Every part but the
 * first prefixes its block, area and gap ids with its id, so the stored "Zählt in" of a student who had only the first part keeps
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

function pool(part: ProgrammeCatalog, rules: TrackRules, given: Pool, prefix: string): Pool {
  if (given.kind === "any") {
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
  if (given.kind !== "areas" || prefix === "") return given;
  const keyed = <T>(record: Readonly<Record<string, T>> | undefined) =>
    record && Object.fromEntries(Object.entries(record).map(([id, v]) => [prefix + id, v]));
  const ranges = keyed(given.ranges);
  const required = given.required?.map((id) => prefix + id);
  return { ...given, ...(ranges ? { ranges } : {}), ...(required ? { required } : {}) };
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

function trackRules(frame: Frame, parts: readonly ProgrammeCatalog[], track: ComposedTrack): TrackRules {
  const own = parts.map((part, index) => forTrack(part.rules, track.tracks[index] as string));
  const groups: { blocks: BlockId[]; weight: number }[] = [];
  const gradeParts: GradePart[] = [];
  const trackParts: TrackPart[] = [];
  const blocks: Block[] = [];
  const thesisWeight = frame.thesis.weight;
  const carrier = track.thesisPart === null ? undefined : own[track.thesisPart];
  const thesis = thesisWeight !== null && carrier ? thesisBlock(carrier) : undefined;
  own.forEach((rules, index) => {
    const part = parts[index] as ProgrammeCatalog;
    const prefix = prefixOf(parts, index);
    const ids = rules.blocks.map((block) => prefix + block.id);
    blocks.push(
      ...rules.blocks.map((block) => ({
        ...block,
        id: prefix + block.id,
        pool: pool(part, rules, block.pool, prefix),
      })),
    );
    const first = groups.length;
    for (const group of rules.grade.groups) {
      // Where the frame weighs the thesis on its own, its block leaves the part's Fachnote; a group of nothing else keeps its
      // place (the parts index the groups) but no weight, or the part's other groups would lose that share of the Gesamtnote.
      const kept = group.blocks.filter((id) => !(index === track.thesisPart && id === thesis?.id));
      groups.push({ blocks: kept.map((id) => prefix + id), weight: kept.length > 0 ? group.weight : 0 });
    }
    const role = part.part?.role as PartRole;
    const weight = frame.grade.weights[role];
    const scale = ownScale(parts, index);
    if (weight !== undefined) {
      const unweighed =
        frame.grade.unweighed?.role === role
          ? (frame.grade.unweighed.ects.find((e) => e.partEcts === rules.totalEcts)?.ects ?? 0)
          : 0;
      gradeParts.push({
        part: index,
        groups: rules.grade.groups.map((_, offset) => first + offset),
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
  const plan = own.flatMap((rules, index): ModelPlanEntry[] => {
    const prefix = prefixOf(parts, index);
    return rules.modelPlan.map((entry) =>
      entry.kind === "block" ? { ...entry, blocks: entry.blocks.map((id) => prefix + id) } : entry,
    );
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

/** The catalog of a degree from its parts' catalogs, in the frame's order; `missing`: the slots the app has no catalog for. */
export function composedCatalog(
  frame: Frame,
  parts: readonly ProgrammeCatalog[],
  missing: readonly PartRole[],
): ProgrammeCatalog {
  const [head] = parts;
  if (!head) throw new Error("A degree needs a part");
  const modules = new Map<ModuleCode, ProgrammeCatalog["modules"][number]>();
  // The part each module counts in: the first that lists it.
  const counted = parts.map((): ModuleCode[] => []);
  parts.forEach((part, index) => {
    const prefix = prefixOf(parts, index);
    for (const module of part.modules) {
      const areas = module.areas.map((id) => prefix + id);
      const held = modules.get(module.code);
      if (!held) counted[index]?.push(module.code);
      modules.set(
        module.code,
        held ? { ...held, areas: [...new Set([...held.areas, ...areas])] } : { ...module, areas },
      );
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
        return {
          id: part.id,
          role: part.part?.role as PartRole,
          name: part.part?.name ?? part.programme,
          department: part.department,
          ...(part.codePrefix ? { codePrefix: part.codePrefix } : {}),
          ...(scale ? { scale: { grades: scale, modules: counted[index] ?? [] } } : {}),
        };
      }),
      missing,
    },
    sources: parts.flatMap((part, index) =>
      part.sources.map((source) => ({ ...source, id: prefixOf(parts, index) + source.id })),
    ),
    modules: [...modules.values()],
    areas: parts.flatMap((part, index) =>
      part.areas.map((area) => ({ ...area, id: prefixOf(parts, index) + area.id })),
    ),
    tracks: tracks.map(({ id, name }) => ({ id, name })),
    undecidedTrack: (tracks[0] as ComposedTrack).id,
    ...(choice.length > 0 ? { trackChoiceStudySemester: Math.min(...choice) } : {}),
    rules: Object.fromEntries(tracks.map((track) => [track.id, trackRules(frame, parts, track)])),
    grades: { ...head.grades, decimals: frame.grade.decimals },
    gaps: parts.flatMap((part, index) => part.gaps.map((gap) => ({ ...gap, id: prefixOf(parts, index) + gap.id }))),
    unchecked: parts.flatMap((part) => part.unchecked),
  };
}
