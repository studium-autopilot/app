import {
  catalogOf,
  choosesThesisPart,
  chosenTrack,
  headedDegree,
  modelPlanColumns,
  moduleShortCode,
  moduleShortName,
  planForStart,
  sharedStudySemesters,
  unitOf,
  type AmountUnit,
  type ProgrammeCatalog,
  type SemesterName,
  type StudyProfile,
  type TrackChoice,
} from "@studium-autopilot/core";
import { nameHead } from "../../ui/charts/pure";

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
  /** What names it where its name doesn't stand whole: in a Staatsexamen the code, which reads as words ("ÜF StR"); else null. */
  brief: string | null;
  /** Its share of the drawn height: its ECTS, or one for each module of a programme that counts none. */
  size: number;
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
      const size = unitOf(catalog) === "ects" ? cell.ects : Math.max(1, cell.ects);
      const chosenLater = {
        key: `${column.studySemester}-${i}`,
        ects: cell.ects,
        size,
        code: null,
        brief: null,
        colour: 0,
        open,
      };
      if (cell.kind === "block") {
        const areas = cell.blocks.map((id) => blocks.find((b) => b.id === id)?.name ?? id).join(" oder ");
        return { ...chosenLater, name: cell.blocks.length > 1 && areas.length > AREAS ? FREE_LABEL : areas };
      }
      if (later && cell.code === rules?.thesis) return { ...chosenLater, name: "Abschlussarbeit" };
      return {
        key: `${column.studySemester}-${i}`,
        ects: cell.ects,
        size,
        code: moduleShortCode(catalog, cell.code),
        name: moduleShortName(catalog, cell.code),
        brief: unitOf(catalog) === "ects" ? null : cell.code,
        // By its place in the plan: another answer never recolours a module.
        colour: ((column.studySemester * 2 + i) % 6) + 1,
        open,
      };
    }),
  }));
}

/** The same while the study start is still being picked, null before: the snapshot's catalog follows the stored one. */
export function draftPlan(
  profile: StudyProfile,
  studyStart: SemesterName | null,
  choice: TrackChoice,
): PlanSemester[] | null {
  return planOf({ catalog: planForStart(catalogOf(profile), { studyStart, leaveSemesters: [] }), profile }, choice);
}

const lastSemester = (plan: readonly PlanSemester[]): number => Math.max(0, ...plan.map((one) => one.n));
/** Whether the student is past the plan's last semester, which then rings none of its columns. */
export const pastPlan = (plan: readonly PlanSemester[], n: number | null): boolean =>
  n !== null && n > lastSemester(plan);

/**
 * "3. Semester: Makro II, Quant. Methoden, Mikro II": the names a phone's columns have no room for, as many as two lines hold,
 * and how many more there are; to a student past the plan's last semester, that it has ended. Modules come before the areas to
 * choose from, whose names run long.
 */
export function semesterLine(plan: readonly PlanSemester[], n: number): string | null {
  if (pastPlan(plan, n)) return `Der Musterplan endet mit dem ${lastSemester(plan)}. Semester, du bist im ${n}.`;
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

/** What a block of `width` and at most `max` lines says: its name, or what names it in short where only the name's beginning fits. */
export function blockLines(block: Pick<PlanBlock, "name" | "brief">, width: number, max: number): string[] {
  const lines = nameHead(block.name, width, "regular", max);
  if (block.brief === null || lines.join(" ") === block.name) return lines;
  // The code, else the code without its kind ahead: "FB BesVerwR", "BesVerwR".
  const briefs = [block.brief, block.brief.slice(block.brief.indexOf(" ") + 1)];
  const whole = briefs.find((brief) => nameHead(brief, width, "regular", 1).join(" ") === brief);
  return whole ? [whole] : lines;
}

/** The height of a line of a module's name, and the most of them a block shows. */
const NAME_LINE = 16;
const NAME_LINES = 4;

/** How many lines of its name a block `height` high shows whole. */
export const nameLines = (height: number, fontScale: number): number =>
  Math.max(0, Math.min(NAME_LINES, Math.floor((height - 4) / (NAME_LINE * fontScale))));

/** The narrowest column whose blocks can say what they are in a Staatsexamen. */
const NAMED_COLUMN = 72;

/**
 * Whether a plan drawn in `area` has the room for its modules' names. Only asked for a Staatsexamen: its eight to twelve semesters
 * of many small blocks left most of them blank on a smaller iPad or window, too narrow for a name or too low for a line of one.
 * Then the plan is drawn as on a phone, with the semester in words.
 */
export function namesFit(
  plan: readonly PlanSemester[],
  area: { width: number; height: number },
  unit: AmountUnit,
  fontScale: number,
): boolean {
  if (unit === "ects") return true;
  const { scale, gap } = blockScale(plan, area.height, unit);
  return area.width / plan.length >= NAMED_COLUMN * fontScale && nameLines(scale - gap, fontScale) > 0;
}

/** The tallest semester, in ECTS at least a full one's: what the stage's height stands for. */
export const planHeight = (plan: readonly PlanSemester[], unit: AmountUnit = "ects"): number =>
  Math.max(
    unit === "ects" ? 30 : 1,
    ...plan.map((semester) => semester.blocks.reduce((sum, block) => sum + block.size, 0)),
  );

/** Between two columns, and between two blocks that have the room. */
export const GAP = 3;
/** The narrowest column "4. jetzt" fits over, shrunk. */
const NOW_COLUMN = 35;

/** A semester's number over its column. The student's own says "jetzt" too where that fits; its ring says it anyway. */
export const semesterLabel = (n: number, now: number | null, column: number): string =>
  n === now && column >= NOW_COLUMN ? `${n}. jetzt` : `${n}.`;

/**
 * How high one unit of a plan is drawn in `area`, and the gap between its blocks. A Staatsexamen's fullest semester has up to
 * eighteen of them: on a phone they stand closer, so that the lowest aren't cut off.
 */
export function blockScale(
  plan: readonly PlanSemester[],
  area: number,
  unit: AmountUnit,
): { scale: number; gap: number } {
  if (unit === "ects") return { scale: area / planHeight(plan), gap: GAP };
  // Less the ring's room above and below.
  const scale = (area - 5) / planHeight(plan, unit);
  return { scale, gap: scale >= 4 + GAP ? GAP : Math.max(0, Math.min(1, scale - 2)) };
}
