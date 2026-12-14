/**
 * The study part of the agent snapshot: programme, the catalog's modules with the student's state, ECTS, grade and milestones.
 * The snapshot names no grade scale, so an assistant reads every grade in it as a German grade: values in juristischen Punkten (a
 * Nebenfach Rechtswissenschaft's modules, its Fachnote, on its own also its Gesamtnote and Zielnote) stay out of it
 * (docs/connector.md › Snapshot).
 */
import { chosenTrack } from "../study/catalog/lookup";
import { PROGRAMMES, programmeOf } from "../study/catalog/registry";
import type { StudyData } from "../study/data";
import { stateOf } from "../study/plan/status";
import { areaCheck } from "../study/rules/areas";
import { ectsSummary } from "../study/rules/ects";
import { overallGrade } from "../study/rules/grade";
import { isPoints, moduleScale, targetOn } from "../study/rules/gradeScale";
import { targetOutlook } from "../study/rules/targetOutlook";
import { assignment, inPlan, trackRules } from "../study/rules/track";
import type { ProgrammeCatalog } from "../study/rules/types";
import { semesterOfDate } from "../study/semester/semesterName";
import { studySemesterNumber } from "../study/semester/studySemesters";
import { studyProgress } from "../study/view/progress";
import type { IsoDate } from "../time/isoDate";
import type { AgentModule, AgentProfile, AgentProgress } from "./types";

export function agentProfile(data: StudyData, today: IsoDate): AgentProfile {
  const id = programmeOf(data.profile);
  const track = chosenTrack(data.catalog, data.profile.track);
  // A degree made of parts names every part ("B.A. Soziologie + Nebenfach Betriebswirtschaftslehre (Bachelor)"); its id stays the
  // first part's, as an assistant has always read it.
  const name = data.catalog.composition ? data.catalog.programme : PROGRAMMES.find((programme) => programme.id === id)?.name;
  return {
    programme: { id, name: name ?? data.catalog.programme },
    studySemester: data.profile.studyStart === null ? null : studySemesterNumber(data.profile, today, semesterOfDate(today)),
    track: track === null ? null : (data.catalog.tracks.find((t) => t.id === track)?.name ?? null),
  };
}

const areaName = (catalog: ProgrammeCatalog, id: string | null | undefined) =>
  id ? catalog.areas.find((area) => area.id === id)?.name : undefined;

/** Every module that counts toward the degree, so an agent can name any of them, not only the planned ones. */
export function agentModules(data: StudyData): AgentModule[] {
  const { catalog, profile } = data;
  return catalog.modules
    .filter((module) => module.countsTowardDegree)
    .map((module): AgentModule => {
      const state = stateOf(data.modules, module.code);
      const placed = assignment(catalog, module, state, profile.track);
      const countsIn = areaName(catalog, placed?.area) ?? placed?.block.name;
      return {
        code: module.code,
        name: module.title,
        ects: module.ects,
        status: state?.status ?? "open",
        inPlan: inPlan(catalog, module, state, profile.track),
        ...(state?.grade !== undefined && !isPoints(moduleScale(catalog, module.code)) ? { grade: state.grade } : {}),
        ...(state?.attempt !== undefined ? { attempt: state.attempt } : {}),
        ...(state?.plannedSemester !== undefined ? { semester: state.plannedSemester } : {}),
        ...(countsIn !== undefined ? { countsIn } : {}),
      };
    });
}

function outlookOf(data: StudyData): Pick<AgentProgress["grade"], "outlook" | "needs"> {
  if (isPoints(data.catalog.grades)) return { outlook: "none" };
  const outlook = targetOutlook(data.catalog, data.modules, data.profile.track, data.profile.targetGrade, data.courses);
  // `part`: a mean in Punkten for a points part's open modules.
  if (outlook.kind === "needs") return outlook.part === undefined ? { outlook: "needs", needs: outlook.average } : { outlook: "none" };
  if (outlook.kind === "done") return { outlook: outlook.reached ? "reached" : "missed" };
  // A degree whose parts grade on different scales and both still open has no single mean.
  if (outlook.kind === "mixed") return { outlook: "none" };
  return { outlook: outlook.kind };
}

/** The grade groups whose means are in Punkten: every group of a catalog on points, else those of a part on points. */
function pointsGroups(catalog: ProgrammeCatalog, choice: StudyData["profile"]["track"]): Set<number> {
  const rule = trackRules(catalog, choice).grade;
  if (isPoints(catalog.grades)) return new Set(rule.groups.map((_, index) => index));
  return new Set((rule.parts ?? []).flatMap((part) => (part.scale && isPoints(part.scale) ? part.groups : [])));
}

export function agentProgress(data: StudyData, today: IsoDate): AgentProgress {
  const { catalog, profile } = data;
  const ects = ectsSummary(data, today);
  const blocks = trackRules(catalog, profile.track).blocks;
  const grade = overallGrade(catalog, data.modules, profile.track, data.courses);
  const areas = areaCheck(catalog, data.modules, profile.track);
  const orientation = ects.orientation;
  const points = isPoints(catalog.grades);
  const inPoints = pointsGroups(catalog, profile.track);
  const target = points ? undefined : targetOn(catalog.grades, profile.targetGrade);
  return {
    ects: {
      earned: ects.earned,
      total: ects.total,
      blocks: ects.blocks.map((block) => ({
        name: blocks.find((b) => b.id === block.block)?.name ?? block.block,
        earned: block.earned,
        min: block.min,
        max: block.max,
      })),
    },
    grade: {
      current: points ? null : grade.grade,
      groups: grade.groups.map((group, index) => ({ weight: group.weight, ects: group.ects, mean: inPoints.has(index) ? null : group.mean })),
      ...(target !== undefined ? { target } : {}),
      ...outlookOf(data),
    },
    orientation: orientation
      ? { met: orientation.met, ects: orientation.ects, required: orientation.required, deadline: orientation.deadline, kind: orientation.kind }
      : null,
    areas: areas
      ? areas.areas.map((tally) => ({ name: tally.area.name, ects: tally.ects, min: tally.range.min, max: tally.range.max, state: tally.state }))
      : null,
    milestones: studyProgress(data, today).milestones.map((milestone) => ({
      kind: milestone.kind,
      date: milestone.date,
      done: milestone.done,
      past: milestone.past,
      estimated: milestone.estimated,
    })),
  };
}
