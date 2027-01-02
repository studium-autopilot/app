/**
 * `study_progress`: grades, ECTS and the regulations' checks as the app computed them; the server adds no rule of its own. With
 * `module`, those modules with their exams; without, the student's planned and started modules. A value in juristischen Punkten
 * carries `scale: "punkte"` and the result a note on that scale, and a degree without a Gesamtnote (its parts grade on different
 * scales) one on why; a Staatsexamen counts `proofs` where others have `ects`: each only where it applies, so other students' results stay as they were (docs/connector.md).
 */
import {
  isStateExam,
  type AgentModule,
  type AgentProgress,
  type AgentSnapshot,
  type OrientationKind,
} from "@studium-autopilot/core";
import { clock } from "../format";
import { NOTES, PART_ROLE_NAMES } from "../notes";
import { FIELD_TEXT, NEXT, TOOL_TEXT } from "../text";
import { matches, resolveModules } from "./modules";
import { fitList } from "./result";
import { A, B, compact, dateTitle, O, output, personal, S } from "./rows";
import type { ToolDefinition } from "./types";

/** What a result's amounts are: ECTS, or in a Staatsexamen the proofs the app counts, which must never read as ECTS. */
type AmountKey = "ects" | "proofs";

const amountKey = (snapshot: AgentSnapshot): AmountKey =>
  isStateExam(snapshot.profile.programme.id) ? "proofs" : "ects";

function moduleRow(module: AgentModule, snapshot: AgentSnapshot, withExams: boolean) {
  const exams = withExams
    ? snapshot.dates
        .filter((row) => row.kind === "exam" && row.module === module.code)
        .map((row) =>
          compact({
            title: dateTitle(row),
            date: row.date,
            start: row.start === undefined ? undefined : clock(row.start),
            sitting: row.exam?.sitting,
            interim_test: row.exam?.interimTest,
            estimated: row.estimated,
            unofficial: row.unofficial,
            done: row.done,
          }),
        )
    : [];
  return compact({
    code: module.code,
    name: module.name,
    [amountKey(snapshot)]: module.ects,
    status: module.status,
    grade: module.points ?? module.grade,
    scale: module.points === undefined ? undefined : PUNKTE,
    attempt: module.attempt,
    semester: module.semester,
    counts_in: module.countsIn,
    not_in_plan: !module.inPlan,
    exams,
  });
}

/**
 * What the regulations' early deadline is. A part's Besonderer Teil may set deadlines for single modules instead of an
 * Orientierungsprüfung (KRPO 2021 § 32), which an assistant must not call one; an app before kinds sent only the former.
 */
const ORIENTATION_KIND: Readonly<Record<OrientationKind, string>> = {
  orientationExam: "orientierungspruefung",
  moduleDeadline: "module_deadlines",
  intermediateExam: "zwischenpruefung",
  firstProof: "erster_leistungsnachweis",
};

/**
 * Whether the grade shows a number the missing parts would change (`current`, an outlook): only then does `parts_left_out` need
 * its note. A degree without any (one with a Fachnote in Punkten has no Gesamtnote) carries the list alone.
 */
const qualifies = (row: { current?: number; outlook?: string }) =>
  row.current !== undefined || (row.outlook !== undefined && row.outlook !== "none");

const PUNKTE = "punkte";

type Grade = AgentProgress["grade"];
type Orientation = NonNullable<AgentProgress["orientation"]>;

/**
 * The grade as agents get it: on Punkte alone in Punkten, with `scale`; a composed degree with its parts' Fachnoten (without
 * weights on `mixedScales`, where there is no Gesamtnote and `groups` stays out so older apps' cross-scale weights never leak).
 * Wherever a value comes in Punkten, `scale` says so and the value is the one in Punkten, whatever else a snapshot holds.
 */
function gradeRow(grade: Grade, key: AmountKey) {
  const groups =
    grade.mixedScales && grade.parts?.length
      ? undefined
      : grade.groups.map((group) =>
          compact({
            weight: grade.mixedScales ? undefined : group.weight,
            [key]: group.ects,
            mean: group.points ?? group.mean ?? undefined,
            scale: group.points === undefined ? undefined : PUNKTE,
          }),
        );
  const parts = grade.parts?.map((part) =>
    compact({
      name: part.name,
      grade: part.points ?? part.grade,
      scale: part.points === undefined ? undefined : PUNKTE,
      weight: grade.mixedScales ? undefined : part.weight,
      [key]: part.ects,
    }),
  );
  const own = grade.points ?? onGermanScale(grade);
  return compact({
    scale: grade.points ? PUNKTE : undefined,
    current: own.current ?? undefined,
    target: own.target,
    outlook: own.outlook,
    needs: own.needs,
    groups,
    parts,
  });
}

/**
 * Early-deadline status: for one rule its own numbers and kind; where several parts of a composed degree each set one, each
 * part's entry on its own so neither different deadlines nor Orientierungsprüfung vs. Fristmodule collapse into one.
 */
function orientationRow(orientation: Orientation, key: AmountKey) {
  if (orientation.parts && orientation.parts.length > 1) {
    const hasExam = orientation.parts.some((part) => part.kind === "orientationExam");
    const hasDeadlines = orientation.parts.some((part) => part.kind === "moduleDeadline");
    const kind =
      hasExam && hasDeadlines ? undefined : ORIENTATION_KIND[hasDeadlines ? "moduleDeadline" : "orientationExam"];
    const note = !hasExam ? NOTES.moduleDeadlines : hasDeadlines ? NOTES.mixedOrientation : undefined;
    const parts = orientation.parts.map((part) => ({
      name: part.name,
      kind: ORIENTATION_KIND[part.kind],
      status: part.met ? "met" : "open",
      [key]: part.ects,
      required: part.required,
      due: part.deadline,
    }));
    return compact({ kind, status: orientation.met ? "met" : "open", parts, note });
  }
  return compact({
    kind: ORIENTATION_KIND[orientation.kind ?? "orientationExam"],
    status: orientation.met ? "met" : "open",
    [key]: orientation.ects,
    required: orientation.required,
    due: orientation.deadline,
    note: orientation.kind === "moduleDeadline" ? NOTES.moduleDeadlines : undefined,
  });
}

/**
 * The German grade fields where the Zielnote lies on the German scale. An app from before Punkte sends a Zielnote that a device on
 * Punkte synced to it (12) as a German one, with an outlook computed on the German scale: neither means anything, so none.
 */
function onGermanScale(grade: Grade): Pick<Grade, "current" | "target" | "outlook" | "needs"> {
  if (grade.target === undefined || (grade.target >= GERMAN_BEST && grade.target <= GERMAN_PASS)) return grade;
  return { current: grade.current, outlook: "none" };
}

const GERMAN_BEST = 1;
const GERMAN_PASS = 4;

/** Some of the exams are graded, but the app formed no Gesamtnote yet. */
const lacksExam = (grade: Grade): boolean =>
  (grade.points ?? grade).current === null && grade.groups.some((group) => group.ects > 0);

/** The notes a result needs: why there is no Gesamtnote, what Punkte are, what proofs count and which day is the last, each only where it applies. */
function resultNote(
  grade: Grade | undefined,
  modules: readonly AgentModule[],
  key: AmountKey,
  milestones: readonly { kind: string }[] = [],
): string | undefined {
  const punkte =
    modules.some((module) => module.points !== undefined) ||
    (grade !== undefined &&
      (grade.points !== undefined ||
        grade.groups.some((g) => g.points !== undefined) ||
        grade.parts?.some((p) => p.points !== undefined)));
  const notes = [
    grade?.mixedScales ? NOTES.noOverall : "",
    punkte ? NOTES.punkte : "",
    key === "proofs" ? NOTES.proofs : "",
    // A Staatsexamen without a grade group forms none (dentistry); with Fachnoten in Punkten `mixedScales` has said why.
    key === "proofs" && grade && !grade.mixedScales && grade.groups.length === 0 ? NOTES.noGesamtnote : "",
    milestones.some(({ kind }) => kind === "stateExamApplication" || kind === "stateExamLatest")
      ? NOTES.stateExams
      : "",
    key === "proofs" && grade && lacksExam(grade) ? NOTES.examsApart : "",
    milestones.some(({ kind }) => kind === "intermediateExam") ? NOTES.intermediateExam : "",
  ].filter(Boolean);
  return notes.length ? notes.join(" ") : undefined;
}

export const studyProgress: ToolDefinition = {
  name: "study_progress",
  ...TOOL_TEXT.study_progress,
  personal: true,
  params: { module: { kind: "module", description: FIELD_TEXT.module } },
  outputSchema: output(
    {
      as_of: O,
      programme: O,
      ects: O,
      grade: O,
      orientation: O,
      areas: A,
      milestones: A,
      modules: A,
      note: S,
      truncated: B,
      next: S,
    },
    ["as_of", "programme"],
  ),
  run(args, { record, clock: now }) {
    const snapshot = record.snapshot;
    const words = args.modules("module");
    const filter = resolveModules(words, snapshot);
    if (!filter.ok) return filter;
    const { profile, progress } = snapshot;
    const key = amountKey(snapshot);
    const programme = compact({
      name: profile.programme.name,
      study_semester: profile.studySemester ?? undefined,
      track: profile.track ?? undefined,
    });
    if (filter.codes !== null) {
      const picked = snapshot.modules.filter((module) => matches(filter.codes, module.code));
      const modules = picked.map((module) => moduleRow(module, snapshot, true));
      const body = compact({ programme, modules, note: resultNote(undefined, picked, key) });
      return {
        ok: true,
        value: fitList(personal(record, now.now(), body), "modules", () => NEXT.narrow("study_progress")),
      };
    }
    const { ects, grade, orientation, areas, milestones } = progress;
    const listed = snapshot.modules.filter((module) => module.inPlan || module.status !== "open");
    const row = gradeRow(grade, key);
    // Once per role: the app sends each once, but the parser takes a list, and a result never grows past its budget.
    const leftOut = grade.partsMissing?.length
      ? [...new Set(grade.partsMissing)].map((role) => PART_ROLE_NAMES[role])
      : undefined;
    const value = personal(
      record,
      now.now(),
      compact({
        programme,
        [key]: {
          done: ects.earned,
          required: ects.total,
          by_block: ects.blocks.map((block) => ({
            name: block.name,
            done: block.earned,
            min: block.min,
            max: block.max,
          })),
          ...(leftOut ? { parts_left_out: leftOut, note: NOTES.ectsPartsLeftOut } : {}),
        },
        grade: compact({
          ...row,
          parts_left_out: leftOut,
          note: leftOut && qualifies(row) ? NOTES.partsLeftOut : undefined,
        }),
        orientation: orientation ? orientationRow(orientation, key) : undefined,
        areas: areas?.map((area) => ({
          name: area.name,
          ects: area.ects,
          min: area.min,
          max: area.max,
          state: area.state,
        })),
        milestones: milestones.map((milestone) =>
          compact({
            kind: milestone.kind,
            part: milestone.part,
            date: milestone.date,
            state: milestone.done === null ? "unknown" : milestone.done ? "done" : "open",
            past: milestone.past,
            estimated: milestone.estimated,
          }),
        ),
        modules: listed.map((module) => moduleRow(module, snapshot, false)),
        note: resultNote(grade, listed, key, milestones),
      }),
    );
    return { ok: true, value: fitList(value, "modules", () => NEXT.narrow("study_progress")) };
  },
};
