import {
  choosesThesisPart,
  chosenTrack,
  headedDegree,
  modelPlanColumns,
  moduleShortCode,
  moduleShortName,
  sharedStudySemesters,
  type ModelPlanCell,
  type ProgrammeCatalog,
  type StudyProfile,
  type TrackChoice,
} from "@studium-autopilot/core";

/** What stands where the plan depends on the Variante. */
export const OPEN_LABEL = "je nach Variante";
/** Several areas to choose from, by name only while the names stay shorter than this. */
const FREE_LABEL = "Module nach Wahl";
const AREAS = 48;
/** Two lines under a phone's plan, on the narrowest too: longer, they would take the plan's own room. */
const LINE = 84;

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

const cellKey = (cell: ModelPlanCell) => `${cell.kind === "module" ? cell.code : cell.blocks.join()} ${cell.ects}`;
const sum = (cells: readonly { ects: number }[]) => cells.reduce((total, cell) => total + cell.ects, 0);

/** What every track plans, semester by semester, and the thesis as one block of its own, whichever part it is written in. */
function thesisLaterColumns(catalog: ProgrammeCatalog) {
  const plans = catalog.tracks.map((track) => modelPlanColumns(catalog, track.id, []));
  return modelPlanColumns(catalog, catalog.undecidedTrack, []).map((column) => {
    const others = plans.map((plan) => plan.find((c) => c.studySemester === column.studySemester)?.cells ?? []);
    const cells = column.cells.filter((cell) => others.every((all) => all.some((c) => cellKey(c) === cellKey(cell))));
    // Nothing where a track goes without one: the second subject, not picked yet, may carry it.
    return { ...column, cells, thesis: Math.min(...others.map(sum)) - sum(cells) };
  });
}

/** The student's model plan as the stage draws it: the chosen Variante's, or what every Variante shares with the rest open. */
export function planOf(
  { catalog, profile }: { catalog: ProgrammeCatalog; profile: StudyProfile },
  choice: TrackChoice,
): PlanSemester[] {
  const chosen = chosenTrack(catalog, choice);
  const track = chosen ?? catalog.undecidedTrack;
  const later = chosen === null && choosesThesisLater(profile);
  const shared = new Set(chosen === null ? sharedStudySemesters(catalog) : []);
  const blocks = catalog.rules[track]?.blocks ?? [];
  const columns = later
    ? thesisLaterColumns(catalog)
    : modelPlanColumns(catalog, track, []).map((column) => ({ ...column, thesis: 0 }));
  return columns.map((column) => {
    const open = chosen === null && !later && !shared.has(column.studySemester);
    const drawn = column.cells.map((cell, i): PlanBlock => {
      if (cell.kind === "block") {
        const areas = cell.blocks.map((id) => blocks.find((b) => b.id === id)?.name ?? id).join(" oder ");
        const name = cell.blocks.length > 1 && areas.length > AREAS ? FREE_LABEL : areas;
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
    });
    const thesis = { key: "thesis", ects: column.thesis, code: null, name: "Abschlussarbeit", colour: 0, open };
    return { n: column.studySemester, blocks: column.thesis > 0 ? [...drawn, thesis] : drawn };
  });
}

/**
 * "3. Semester: Makro II, Quant. Methoden, Mikro II": the names a phone's columns have no room for, as many as two lines hold,
 * and how many more there are; null outside the plan. Modules come before the areas to choose from, whose names run long.
 */
export function semesterLine(plan: readonly PlanSemester[], n: number): string | null {
  const semester = plan.find((one) => one.n === n);
  if (!semester) return null;
  const head = `${n}. Semester: `;
  const known = semester.blocks.filter((block) => !block.open);
  if (known.length === 0) return head + OPEN_LABEL;
  const inOrder = [...known.filter((block) => block.code !== null), ...known.filter((block) => block.code === null)];
  const names = [...new Set(inOrder.map((block) => block.name))];
  if (`${head}${names.join(", ")}`.length <= LINE) return head + names.join(", ");
  const shown: string[] = [];
  for (const name of names) if (`${head}${[...shown, name].join(", ")} und 9 weiteres`.length <= LINE) shown.push(name);
  if (shown.length === 0) return head + FREE_LABEL;
  const more = names.length - shown.length;
  return `${head}${shown.join(", ")} und ${more} ${more === 1 ? "weiteres" : "weitere"}`;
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
