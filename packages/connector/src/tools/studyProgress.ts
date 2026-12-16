/**
 * `study_progress`: grades, ECTS and the regulations' checks as the app computed them; the server adds no rule of its own. With
 * `module`, those modules with their exams; without, the student's planned and started modules.
 */
import type { AgentModule, AgentSnapshot, OrientationKind } from "@studium-autopilot/core";
import { clock } from "../format";
import { NOTES, PART_ROLE_NAMES } from "../notes";
import { FIELD_TEXT, NEXT, TOOL_TEXT } from "../text";
import { matches, resolveModules } from "./modules";
import { fitList } from "./result";
import { A, B, compact, dateTitle, O, output, personal, S } from "./rows";
import type { ToolDefinition } from "./types";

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
    ects: module.ects,
    status: module.status,
    grade: module.grade,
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
const ORIENTATION_KIND: Readonly<Record<OrientationKind, string>> = { orientationExam: "orientierungspruefung", moduleDeadline: "module_deadlines" };

/**
 * Whether the grade shows a number the missing parts would change (`current`, an outlook): only then does `parts_left_out` need
 * its note. A degree without any (one with a Fachnote in Punkten has no Gesamtnote) carries the list alone.
 */
const qualifies = (row: { current?: number; outlook?: string }) => row.current !== undefined || (row.outlook !== undefined && row.outlook !== "none");

export const studyProgress: ToolDefinition = {
  name: "study_progress",
  ...TOOL_TEXT.study_progress,
  personal: true,
  params: { module: { kind: "module", description: FIELD_TEXT.module } },
  outputSchema: output({ as_of: O, programme: O, ects: O, grade: O, orientation: O, areas: A, milestones: A, modules: A, truncated: B, next: S }, ["as_of", "programme"]),
  run(args, { record, clock: now }) {
    const snapshot = record.snapshot;
    const words = args.modules("module");
    const filter = resolveModules(words, snapshot);
    if (!filter.ok) return filter;
    const { profile, progress } = snapshot;
    const programme = compact({ name: profile.programme.name, study_semester: profile.studySemester ?? undefined, track: profile.track ?? undefined });
    if (filter.codes !== null) {
      const modules = snapshot.modules.filter((module) => matches(filter.codes, module.code)).map((module) => moduleRow(module, snapshot, true));
      return { ok: true, value: fitList(personal(record, now.now(), { programme, modules }), "modules", () => NEXT.narrow("study_progress")) };
    }
    const { ects, grade, orientation, areas, milestones } = progress;
    const row = compact({
      current: grade.current ?? undefined,
      target: grade.target,
      outlook: grade.outlook,
      needs: grade.needs,
      groups: grade.groups.map((group) => compact({ weight: group.weight, ects: group.ects, mean: group.mean ?? undefined })),
    });
    const value = personal(record, now.now(), compact({
      programme,
      ects: { done: ects.earned, required: ects.total, by_block: ects.blocks.map((block) => ({ name: block.name, done: block.earned, min: block.min, max: block.max })) },
      grade: compact({
        ...row,
        // Once per role: the app sends each once, but the parser takes a list, and a result never grows past its budget.
        parts_left_out: grade.partsMissing && [...new Set(grade.partsMissing)].map((role) => PART_ROLE_NAMES[role]),
        note: grade.partsMissing?.length && qualifies(row) ? NOTES.partsLeftOut : undefined,
      }),
      orientation: orientation
        ? compact({
            kind: ORIENTATION_KIND[orientation.kind ?? "orientationExam"],
            status: orientation.met ? "met" : "open",
            ects: orientation.ects,
            required: orientation.required,
            due: orientation.deadline,
            note: orientation.kind === "moduleDeadline" ? NOTES.moduleDeadlines : undefined,
          })
        : undefined,
      areas: areas?.map((area) => ({ name: area.name, ects: area.ects, min: area.min, max: area.max, state: area.state })),
      milestones: milestones.map((milestone) =>
        compact({ kind: milestone.kind, date: milestone.date, state: milestone.done === null ? "unknown" : milestone.done ? "done" : "open", past: milestone.past, estimated: milestone.estimated }),
      ),
      modules: snapshot.modules.filter((module) => module.inPlan || module.status !== "open").map((module) => moduleRow(module, snapshot, false)),
    }));
    return { ok: true, value: fitList(value, "modules", () => NEXT.narrow("study_progress")) };
  },
};
