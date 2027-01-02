/**
 * The study part of the agent snapshot: programme, the catalog's modules with the student's state, ECTS, grade and milestones.
 * A reader that knows no scale reads every grade as a German grade, so values in juristischen Punkten (a Nebenfach
 * Rechtswissenschaft's modules, its Fachnote, on its own also its Gesamtnote and Zielnote) go only to `points` fields, which an
 * older server doesn't read. A degree with such a part has no Gesamtnote (`OverallGrade.mixedScales`), so no Zielnote or outlook
 * either; it carries each part's Fachnote on its own scale instead (docs/connector.md).
 */
import { chosenTrack, moduleShortName } from "../study/catalog/lookup";
import { PROGRAMMES, programmeOf } from "../study/catalog/registry";
import type { StudyData } from "../study/data";
import { stateOf } from "../study/plan/status";
import { areaCheck } from "../study/rules/areas";
import { ectsSummary, type EctsSummary } from "../study/rules/ects";
import { overallGrade } from "../study/rules/grade";
import type { PartGrade } from "../study/rules/gradeParts";
import { isPoints, moduleScale, targetOn } from "../study/rules/gradeScale";
import { targetOutlook } from "../study/rules/targetOutlook";
import { assignment, inPlan, trackRules } from "../study/rules/track";
import type { BlockId, ProgrammeCatalog, TrackChoice } from "../study/rules/types";
import { semesterOfDate } from "../study/semester/semesterName";
import { studySemesterNumber } from "../study/semester/studySemesters";
import { milestoneDeadline } from "../study/view/milestones";
import { studyProgress, type Milestone } from "../study/view/progress";
import type { IsoDate } from "../time/isoDate";
import type { AgentModule, AgentOrientationPart, AgentOutlook, AgentProfile, AgentProgress } from "./types";

export function agentProfile(data: StudyData, today: IsoDate): AgentProfile {
  const id = programmeOf(data.profile);
  const track = chosenTrack(data.catalog, data.profile.track);
  // A degree made of parts names every part ("B.A. Soziologie + Nebenfach Betriebswirtschaftslehre (Bachelor)"); its id stays the
  // first part's, as an assistant has always read it.
  const name = data.catalog.composition
    ? data.catalog.programme
    : PROGRAMMES.find((programme) => programme.id === id)?.name;
  return {
    programme: { id, name: name ?? data.catalog.programme },
    studySemester:
      data.profile.studyStart === null ? null : studySemesterNumber(data.profile, today, semesterOfDate(today)),
    track: track === null ? null : (data.catalog.tracks.find((t) => t.id === track)?.name ?? null),
  };
}

const areaName = (catalog: ProgrammeCatalog, id: string | null | undefined) =>
  id ? catalog.areas.find((area) => area.id === id)?.name : undefined;

/** Block names for a track: where a composed degree's parts share a name ("Fachwissenschaft"), qualify each with its part's name. */
function blockNames(catalog: ProgrammeCatalog, choice: TrackChoice): Map<BlockId, string> {
  const rules = trackRules(catalog, choice);
  const byId = new Map(rules.blocks.map((block) => [block.id, block.name]));
  const partOf = new Map<BlockId, string>();
  const owners = new Map<string, Set<number>>();
  if (catalog.composition && rules.parts) {
    rules.parts.forEach((part, index) => {
      const name = catalog.composition?.parts[index]?.name;
      if (!name) return;
      for (const id of part.blocks) {
        partOf.set(id, name);
        const blockName = byId.get(id);
        if (blockName !== undefined) owners.set(blockName, (owners.get(blockName) ?? new Set()).add(index));
      }
    });
  }
  return new Map(
    rules.blocks.map((block) => {
      const part = (owners.get(block.name)?.size ?? 0) > 1 ? partOf.get(block.id) : undefined;
      return [block.id, part ? `${part}: ${block.name}` : block.name];
    }),
  );
}

/** Every module that counts toward the degree, so an agent can name any of them, not only the planned ones. */
export function agentModules(data: StudyData): AgentModule[] {
  const { catalog, profile } = data;
  const names = blockNames(catalog, profile.track);
  return catalog.modules
    .filter((module) => module.countsTowardDegree)
    .map((module): AgentModule => {
      const state = stateOf(data.modules, module.code);
      const placed = assignment(catalog, module, state, profile.track);
      const countsIn =
        areaName(catalog, placed?.area) ?? (placed ? (names.get(placed.block.id) ?? placed.block.name) : undefined);
      return {
        code: module.code,
        name: module.title,
        ects: module.ects,
        status: state?.status ?? "open",
        inPlan: inPlan(catalog, module, state, profile.track),
        ...(state?.grade === undefined
          ? {}
          : isPoints(moduleScale(catalog, module.code))
            ? { points: state.grade }
            : { grade: state.grade }),
        ...(state?.attempt !== undefined ? { attempt: state.attempt } : {}),
        ...(state?.plannedSemester !== undefined ? { semester: state.plannedSemester } : {}),
        ...(countsIn !== undefined ? { countsIn } : {}),
      };
    });
}

function outlookOf(data: StudyData, target: number | undefined): { outlook: AgentOutlook; needs?: number } {
  if (target === undefined) return { outlook: "none" };
  const outlook = targetOutlook(data.catalog, data.modules, data.profile.track, target, data.courses);
  if (outlook.kind === "needs") return { outlook: "needs", needs: outlook.average };
  if (outlook.kind === "done") return { outlook: outlook.reached ? "reached" : "missed" };
  return { outlook: outlook.kind };
}

/** The grade groups whose means are in Punkten: every group of a catalog on points, else those of a part on points. */
function pointsGroups(catalog: ProgrammeCatalog, choice: TrackChoice): Set<number> {
  const rule = trackRules(catalog, choice).grade;
  if (isPoints(catalog.grades)) return new Set(rule.groups.map((_, index) => index));
  return new Set((rule.parts ?? []).flatMap((part) => (part.scale && isPoints(part.scale) ? part.groups : [])));
}

/** Each part's Fachnote on its own scale, by the part's name (the thesis where the frame weighs it on its own, by its title). */
function partGrades(
  catalog: ProgrammeCatalog,
  parts: readonly PartGrade[],
  choice: TrackChoice,
  withWeight: boolean,
): NonNullable<AgentProgress["grade"]["parts"]> {
  const rules = trackRules(catalog, choice).grade.parts ?? [];
  const thesis = catalog.modules.find((module) => module.code === trackRules(catalog, choice).thesis)?.title;
  return parts.map((part, index) => {
    const name =
      part.part === "thesis"
        ? (thesis ?? "thesis")
        : (rules[index]?.name ?? catalog.composition?.parts[part.part]?.name ?? catalog.programme);
    const scale = rules[index]?.scale ?? catalog.grades;
    const mean = part.mean === null ? {} : isPoints(scale) ? { points: part.mean } : { grade: part.mean };
    return { name, ...mean, ...(withWeight ? { weight: part.weight } : {}), ects: part.ects };
  });
}

/** Per-part orientation entries of a composed degree when more than one part sets its own rule. */
function orientationParts(catalog: ProgrammeCatalog, ects: EctsSummary): AgentOrientationPart[] | undefined {
  const parts =
    ects.parts?.flatMap((part, index): AgentOrientationPart[] =>
      part.orientation
        ? [
            {
              name: catalog.composition?.parts[index]?.name ?? catalog.programme,
              met: part.orientation.met,
              ects: part.orientation.ects,
              required: part.orientation.required,
              deadline: part.orientation.deadline,
              kind: part.orientation.kind,
            },
          ]
        : [],
    ) ?? [];
  return parts.length > 1 ? parts : undefined;
}

/**
 * A milestone's kind for an assistant: the step of a part whose Besonderer Teil sets Fristmodule instead of an
 * Orientierungsprüfung (`OrientationKind`) is "moduleDeadlines", never "orientation", each part by its own kind; a further exam
 * with a deadline is that exam ("intermediateExam").
 */
function milestoneKind(milestone: Milestone, ects: EctsSummary): string {
  const status = milestoneDeadline(ects, milestone);
  if (status?.kind === "moduleDeadline") return "moduleDeadlines";
  return milestone.kind === "furtherDeadline" && status ? status.kind : milestone.kind;
}

export function agentProgress(data: StudyData, today: IsoDate): AgentProgress {
  const { catalog, profile } = data;
  const ects = ectsSummary(data, today);
  const names = blockNames(catalog, profile.track);
  const grade = overallGrade(catalog, data.modules, profile.track, data.courses);
  const areas = areaCheck(catalog, data.modules, profile.track);
  const orientation = ects.orientation;
  const perPartOrientation = orientationParts(catalog, ects);
  const points = isPoints(catalog.grades);
  const inPoints = pointsGroups(catalog, profile.track);
  // A Zielnote stands for a Gesamtnote: on points alone one in Punkten, none where the parts' scales leave the degree without one.
  const target = grade.mixedScales || grade.none ? undefined : targetOn(catalog.grades, profile.targetGrade);
  const german = points ? undefined : target;
  const missing = [...new Set(catalog.composition?.missing ?? [])];
  return {
    ects: {
      earned: ects.earned,
      total: ects.total,
      blocks: ects.blocks.map((block) => ({
        name: names.get(block.block) ?? block.block,
        earned: block.earned,
        min: block.min,
        max: block.max,
      })),
    },
    grade: {
      current: points ? null : grade.grade,
      // On mixedScales there is no Gesamtnote; `parts` carries each Fachnote on its own scale without cross-scale weights.
      groups: grade.mixedScales
        ? []
        : grade.groups.map((group, index) =>
            inPoints.has(index)
              ? {
                  weight: group.weight,
                  ects: group.ects,
                  mean: null,
                  ...(group.mean !== null ? { points: group.mean } : {}),
                }
              : { weight: group.weight, ects: group.ects, mean: group.mean },
          ),
      ...(german !== undefined ? { target: german } : {}),
      ...(points ? { outlook: "none" as const } : outlookOf(data, german)),
      ...(points
        ? { points: { current: grade.grade, ...(target !== undefined ? { target } : {}), ...outlookOf(data, target) } }
        : {}),
      ...(grade.mixedScales ? { mixedScales: true as const } : {}),
      ...(grade.parts?.length ? { parts: partGrades(catalog, grade.parts, profile.track, !grade.mixedScales) } : {}),
      ...(missing.length > 0 ? { partsMissing: missing } : {}),
    },
    orientation: orientation
      ? {
          met: orientation.met,
          ects: orientation.ects,
          required: orientation.required,
          deadline: orientation.deadline,
          kind: orientation.kind,
          ...(perPartOrientation ? { parts: perPartOrientation } : {}),
        }
      : null,
    areas: areas
      ? areas.areas.map((tally) => ({
          name: tally.area.name,
          ects: tally.ects,
          min: tally.range.min,
          max: tally.range.max,
          state: tally.state,
        }))
      : null,
    milestones: studyProgress(data, today).milestones.map((milestone) => {
      const exam =
        milestone.kind === "stateExamApplication" || milestone.kind === "stateExamLatest"
          ? trackRules(catalog, profile.track).stateExams?.[milestone.index ?? 0]?.module
          : undefined;
      const part =
        exam !== undefined
          ? moduleShortName(catalog, exam)
          : milestone.part === undefined
            ? undefined
            : catalog.composition?.parts[milestone.part]?.name;
      return {
        kind: milestoneKind(milestone, ects),
        ...(part !== undefined ? { part } : {}),
        date: milestone.date,
        done: milestone.done,
        past: milestone.past,
        estimated: milestone.estimated,
      };
    }),
  };
}
