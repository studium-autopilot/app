import {
  catalogOf,
  choosesThesisPart,
  chosenTrack,
  headedDegree,
  modelPlanColumns,
  moduleShortCode,
  moduleShortName,
  sharedStudySemesters,
  type ProgrammeCatalog,
  type StudyProfile,
  type TrackChoice,
} from "@studium-autopilot/core";

/** Several areas to choose from, by name only while the names stay shorter than this. */
const FREE_LABEL = "Module nach Wahl";
const AREAS = 48;

export interface PlanBlock {
  key: string;
  ects: number;
  /** Null: a block the student chooses modules for. */
  code: string | null;
  name: string;
  /** Which of the app's module colours it takes. */
  colour: number;
  /** Differs between the Varianten while the choice is open. */
  open: boolean;
}

export interface PlanSemester {
  n: number;
  blocks: readonly PlanBlock[];
}

/** Whether the degree's tracks only say in which part the thesis is written: a choice for later, which nobody is asked here. */
export function choosesThesisLater(profile: StudyProfile): boolean {
  const degree = headedDegree(profile);
  return degree !== null && choosesThesisPart(degree.frame);
}

/**
 * The student's model plan as the stage draws it: the chosen Variante's, or what every Variante shares with the rest open. Where
 * the tracks only place the thesis, the plan of the undecided one, whose thesis then names no subject. Null for a Variante the
 * catalog has no plan for (a double degree spent half abroad).
 */
export function planOf(
  { catalog, profile }: { catalog: ProgrammeCatalog; profile: StudyProfile },
  choice: TrackChoice,
): PlanSemester[] | null {
  const chosen = chosenTrack(catalog, choice);
  const track = chosen ?? catalog.undecidedTrack;
  const later = chosen === null && choosesThesisLater(profile);
  const shared = new Set(chosen === null ? sharedStudySemesters(catalog) : []);
  const rules = catalog.rules[track];
  const blocks = rules?.blocks ?? [];
  const columns = modelPlanColumns(catalog, track, []);
  if (columns.length === 0) return null;
  return columns.map((column) => ({
    n: column.studySemester,
    blocks: column.cells.map((cell, i): PlanBlock => {
      const open = chosen === null && !later && !shared.has(column.studySemester);
      const chosenLater = { key: `${column.studySemester}-${i}`, ects: cell.ects, code: null, colour: 0, open };
      if (cell.kind === "block") {
        const areas = cell.blocks.map((id) => blocks.find((b) => b.id === id)?.name ?? id).join(" oder ");
        return { ...chosenLater, name: cell.blocks.length > 1 && areas.length > AREAS ? FREE_LABEL : areas };
      }
      if (later && cell.code === rules?.thesis) return { ...chosenLater, name: "Abschlussarbeit" };
      return {
        key: `${column.studySemester}-${i}`,
        ects: cell.ects,
        code: moduleShortCode(catalog, cell.code),
        name: moduleShortName(catalog, cell.code),
        // By its place in the plan: another answer never recolours a module.
        colour: ((column.studySemester * 2 + i) % 6) + 1,
        open,
      };
    }),
  }));
}
