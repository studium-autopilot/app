import {
  chosenTrack,
  modelPlanColumns,
  moduleShortCode,
  moduleShortName,
  sharedStudySemesters,
  type ProgrammeCatalog,
  type TrackChoice,
} from "@studium-autopilot/core";

/** What stands where the plan depends on the Variante. */
export const OPEN_LABEL = "je nach Variante";
/** Modules a phone's line names before it counts the rest. */
const NAMED = 3;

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

/** The programme's model plan as the stage draws it: the chosen Variante's, or what every Variante shares with the rest open. */
export function planOf(catalog: ProgrammeCatalog, choice: TrackChoice): PlanSemester[] {
  const chosen = chosenTrack(catalog, choice);
  const track = chosen ?? catalog.undecidedTrack;
  const shared = new Set(chosen === null ? sharedStudySemesters(catalog) : []);
  const blocks = catalog.rules[track]?.blocks ?? [];
  return modelPlanColumns(catalog, track, []).map((column) => ({
    n: column.studySemester,
    blocks: column.cells.map((cell, i): PlanBlock => {
      const open = chosen === null && !shared.has(column.studySemester);
      if (cell.kind === "block") {
        const name = cell.blocks.map((id) => blocks.find((b) => b.id === id)?.name ?? id).join(" oder ");
        return { key: `${column.studySemester}-${i}`, ects: cell.ects, code: null, name, colour: 0, open };
      }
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

/** "3. Semester: Makro II, Quant. Methoden, Mikro II": the names a phone's columns have no room for; null outside the plan. */
export function semesterLine(plan: readonly PlanSemester[], n: number): string | null {
  const semester = plan.find((one) => one.n === n);
  if (!semester) return null;
  const names = semester.blocks.filter((block) => !block.open).map((block) => block.name);
  const more = names.length - NAMED;
  const list = more > 1 ? `${names.slice(0, NAMED).join(", ")} und ${more} weitere` : names.join(", ");
  return `${n}. Semester: ${list || OPEN_LABEL}`;
}

/** Neighbouring semesters that wait for the Variante as one stretch, the others and the student's own (`now`) each on its own. */
export function stretches(plan: readonly PlanSemester[], now: number | null): PlanSemester[][] {
  const out: PlanSemester[][] = [];
  const open = (semester?: PlanSemester) => Boolean(semester?.blocks.length && semester.blocks.every((b) => b.open));
  for (const semester of plan) {
    const last = out[out.length - 1];
    if (last && open(semester) && open(last[0]) && semester.n !== now && last[0]?.n !== now) last.push(semester);
    else out.push([semester]);
  }
  return out;
}

/** The tallest semester's ECTS, at least a full one's: what the stage's height stands for. */
export const planHeight = (plan: readonly PlanSemester[]): number =>
  Math.max(30, ...plan.map((semester) => semester.blocks.reduce((sum, block) => sum + block.ects, 0)));
